#include "phase2.hpp"
#include "fp_env.hpp"
#include <algorithm>
#include <cmath>
#include <utility>
namespace atlas::phase2 {
namespace {
constexpr double g=9.80665;
constexpr double kAssumedBrakeDecelG=0.9;   // UNVERIFIED heuristic
constexpr double kAssumedCgHeightM=1.1;     // UNVERIFIED heuristic (typical road-car CG is lower)
// NaN-preserving clamp: unlike std::max/std::min it never converts NaN into a bound.
double clamp(double x,double lo,double hi){return x<lo?lo:(x>hi?hi:x);}
double round_step(double x,double step){return std::round(x/step)*step;}

// Applies a range limit and records every adjustment. A non-finite value is an error, never a clamp.
struct Limiter {
  std::vector<std::string>& notes; std::string error;
  void apply(double& x,double lo,double hi,const char* name){
    if(!error.empty()) return;
    if(!std::isfinite(x)){error=std::string(name)+" is not finite before range limiting";return;}
    const double y=clamp(x,lo,hi);
    if(y!=x){notes.push_back(std::string(name)+" adjusted to configured range limit");x=y;}
  }
};
bool in_closed(double x,double lo,double hi){return std::isfinite(x)&&x>=lo&&x<=hi;}
}
Fh5Ranges fh5_grip_street_ranges(){
  // Unconfirmed fixture (see data/adapters/fh5/grip-street-ranges.json). Fields are assigned by
  // name so that this table cannot silently drift out of alignment with the manifest.
  Fh5Ranges r{};
  r.spring_min=100.0; r.spring_max=1000.0;
  r.ride_min=0.0; r.ride_max=20.0;
  r.damper_min=1.0; r.damper_max=20.0;
  r.arb_min=1.0; r.arb_max=20.0;
  r.camber_min=-5.0; r.camber_max=5.0;
  r.toe_min=-2.0; r.toe_max=2.0;
  r.caster_min=1.0; r.caster_max=10.0;
  r.pressure_min=1.0; r.pressure_max=10.0;
  r.diff_min=0.0; r.diff_max=100.0;
  r.brake_balance_min=0.0; r.brake_balance_max=100.0;
  r.brake_pressure_min=0.0; r.brake_pressure_max=100.0;
  return r;
}
bool validate_vehicle(const VehicleInput& v,std::string& error){
  if(!in_closed(v.mass_kg,1.0,100000.0)){error="invalid vehicle input: mass_kg";return false;}
  if(!in_closed(v.front_weight_fraction,0.05,0.95)){error="invalid vehicle input: front_weight_fraction";return false;}
  if(!in_closed(v.wheelbase_m,0.1,20.0)){error="invalid vehicle input: wheelbase_m";return false;}
  if(!in_closed(v.track_m,0.1,10.0)){error="invalid vehicle input: track_m";return false;}
  if(!in_closed(v.tire_diameter_m,0.05,5.0)){error="invalid vehicle input: tire_diameter_m";return false;}
  if(!in_closed(v.power_kw,0.0,100000.0)){error="invalid vehicle input: power_kw";return false;}
  if(!in_closed(v.torque_nm,0.0,100000.0)){error="invalid vehicle input: torque_nm";return false;}
  if(v.drivetrain!=Drivetrain::FWD&&v.drivetrain!=Drivetrain::RWD&&v.drivetrain!=Drivetrain::AWD){error="invalid vehicle input: drivetrain";return false;}
  return true;
}
bool validate_ranges(const Fh5Ranges& r,std::string& error){
  const double pairs[][2]={{r.spring_min,r.spring_max},{r.ride_min,r.ride_max},{r.damper_min,r.damper_max},{r.arb_min,r.arb_max},{r.camber_min,r.camber_max},{r.toe_min,r.toe_max},{r.caster_min,r.caster_max},{r.pressure_min,r.pressure_max},{r.diff_min,r.diff_max},{r.brake_balance_min,r.brake_balance_max},{r.brake_pressure_min,r.brake_pressure_max}};
  for(const auto& p:pairs) if(!std::isfinite(p[0])||!std::isfinite(p[1])||p[0]>p[1]){error="invalid tuning range table";return false;}
  return true;
}
bool compose_grip_street(const VehicleInput& v,const Fh5Ranges& r,Tune& out,std::string& error){
  if(!validate_vehicle(v,error)) return false;
  if(!validate_ranges(r,error)) return false;
  Tune t{};
  // M4: target street ride frequency, flat-ride rear bias, and corner-weight wheel rates.
  const double ff=v.front_weight_fraction, rf=1.0-ff, hz_f=1.55, hz_r=1.65;
  const double wf=v.mass_kg*g*ff/2.0, wr=v.mass_kg*g*rf/2.0;
  const double wheel_f=4.0*wf*hz_f*hz_f/1000.0, wheel_r=4.0*wr*hz_r*hz_r/1000.0;
  t.spring_front=round_step(wheel_f*1.05,1.0); t.spring_rear=round_step(wheel_r*1.05,1.0);
  t.ride_front=round_step(8.0-(v.mass_kg/2000.0),0.1); t.ride_rear=round_step(t.ride_front+0.2,0.1);
  // M5: critical damping c=2*sqrt(k*m), game scale is a calibrated fraction.
  const double cf=2.0*std::sqrt(std::max(1.0,wheel_f*1000.0*wf/g))*0.18;
  const double cr=2.0*std::sqrt(std::max(1.0,wheel_r*1000.0*wr/g))*0.18;
  t.bump_front=round_step(cf*0.35,0.1); t.bump_rear=round_step(cr*0.35,0.1);
  t.rebound_front=round_step(cf*0.65,0.1); t.rebound_rear=round_step(cr*0.65,0.1);
  // M7: mechanical roll stiffness follows static balance with a small street understeer bias.
  const double front_bias=clamp(ff+0.025,0.35,0.70);
  t.arb_front=round_step(20.0*front_bias,0.1); t.arb_rear=round_step(20.0*(1.0-front_bias),0.1);
  // M6: modest lateral-load camber, neutral toe, drivetrain-aware caster.
  t.camber_front=round_step(clamp(-1.0-0.8*(v.track_m/2.0),-3.0,-0.5),0.1);
  t.camber_rear=round_step(clamp(-0.7-0.5*(v.track_m/2.0),-2.5,-0.2),0.1);
  t.toe_front=0.0; t.toe_rear=0.1; t.caster=(v.drivetrain==Drivetrain::FWD?5.5:6.5);
  // M10: load-based cold pressure target for a normal street tire window.
  t.pressure_front=round_step(clamp(2.00+wf/(v.track_m*10000.0),1.8,2.4),0.1);
  t.pressure_rear=round_step(clamp(2.00+wr/(v.track_m*10000.0),1.8,2.4),0.1);
  // M11: drivetrain-specific stability-first differential baseline.
  if(v.drivetrain==Drivetrain::FWD){t.diff_accel=35.0;t.diff_decel=10.0;} else if(v.drivetrain==Drivetrain::RWD){t.diff_accel=60.0;t.diff_decel=25.0;} else {t.diff_accel=50.0;t.diff_decel=20.0;}
  // M12: ideal front brake-force share under braking: static front axle share plus longitudinal load
  // transfer, ff + (a/g)(h/L). wf is a PER-WHEEL weight, so the front AXLE static weight is 2*wf; the
  // Phase 5 code added half the axle transfer to a per-wheel weight, i.e. returned half the share.
  // The 0.9 g deceleration and 1.1 m CG height are UNVERIFIED assumptions (CG height is not an input).
  const double transfer=v.mass_kg*g*kAssumedBrakeDecelG*kAssumedCgHeightM/v.wheelbase_m; const double front_brake=(2.0*wf+transfer)/(v.mass_kg*g);
  t.brake_balance=round_step(clamp(front_brake*100.0,45.0,65.0),1.0); t.brake_pressure=70.0;
  Limiter lim{t.notes,{}};
  lim.apply(t.spring_front,r.spring_min,r.spring_max,"spring_front");lim.apply(t.spring_rear,r.spring_min,r.spring_max,"spring_rear");
  lim.apply(t.ride_front,r.ride_min,r.ride_max,"ride_front");lim.apply(t.ride_rear,r.ride_min,r.ride_max,"ride_rear");
  lim.apply(t.bump_front,r.damper_min,r.damper_max,"bump_front");lim.apply(t.bump_rear,r.damper_min,r.damper_max,"bump_rear");
  lim.apply(t.rebound_front,r.damper_min,r.damper_max,"rebound_front");lim.apply(t.rebound_rear,r.damper_min,r.damper_max,"rebound_rear");
  lim.apply(t.arb_front,r.arb_min,r.arb_max,"arb_front");lim.apply(t.arb_rear,r.arb_min,r.arb_max,"arb_rear");
  lim.apply(t.camber_front,r.camber_min,r.camber_max,"camber_front");lim.apply(t.camber_rear,r.camber_min,r.camber_max,"camber_rear");
  lim.apply(t.toe_front,r.toe_min,r.toe_max,"toe_front");lim.apply(t.toe_rear,r.toe_min,r.toe_max,"toe_rear");
  lim.apply(t.caster,r.caster_min,r.caster_max,"caster");
  lim.apply(t.pressure_front,r.pressure_min,r.pressure_max,"pressure_front");lim.apply(t.pressure_rear,r.pressure_min,r.pressure_max,"pressure_rear");
  lim.apply(t.diff_accel,r.diff_min,r.diff_max,"diff_accel");lim.apply(t.diff_decel,r.diff_min,r.diff_max,"diff_decel");
  lim.apply(t.brake_balance,r.brake_balance_min,r.brake_balance_max,"brake_balance");lim.apply(t.brake_pressure,r.brake_pressure_min,r.brake_pressure_max,"brake_pressure");
  if(!lim.error.empty()){error=lim.error;return false;}
  if(!validate(t,r,error)) return false;
  out=std::move(t); error.clear(); return true;
}
bool validate(const Tune& t,const Fh5Ranges& r,std::string& error){
  const double all[]={t.spring_front,t.spring_rear,t.ride_front,t.ride_rear,t.bump_front,t.bump_rear,t.rebound_front,t.rebound_rear,t.arb_front,t.arb_rear,t.camber_front,t.camber_rear,t.toe_front,t.toe_rear,t.caster,t.pressure_front,t.pressure_rear,t.diff_accel,t.diff_decel,t.brake_balance,t.brake_pressure};
  for(double x:all) if(!std::isfinite(x)){error="non-finite tune value";return false;}
  const auto in=[](double x,double lo,double hi){return x>=lo&&x<=hi;};
  if(!in(t.spring_front,r.spring_min,r.spring_max)||!in(t.spring_rear,r.spring_min,r.spring_max)){error="spring out of range";return false;}
  if(!in(t.ride_front,r.ride_min,r.ride_max)||!in(t.ride_rear,r.ride_min,r.ride_max)){error="ride height out of range";return false;}
  if(!in(t.bump_front,r.damper_min,r.damper_max)||!in(t.bump_rear,r.damper_min,r.damper_max)||!in(t.rebound_front,r.damper_min,r.damper_max)||!in(t.rebound_rear,r.damper_min,r.damper_max)){error="damper out of range";return false;}
  if(!in(t.arb_front,r.arb_min,r.arb_max)||!in(t.arb_rear,r.arb_min,r.arb_max)){error="anti-roll bar out of range";return false;}
  if(!in(t.camber_front,r.camber_min,r.camber_max)||!in(t.camber_rear,r.camber_min,r.camber_max)||!in(t.toe_front,r.toe_min,r.toe_max)||!in(t.toe_rear,r.toe_min,r.toe_max)||!in(t.caster,r.caster_min,r.caster_max)){error="alignment out of range";return false;}
  if(!in(t.pressure_front,r.pressure_min,r.pressure_max)||!in(t.pressure_rear,r.pressure_min,r.pressure_max)){error="tire pressure out of range";return false;}
  if(!in(t.diff_accel,r.diff_min,r.diff_max)||!in(t.diff_decel,r.diff_min,r.diff_max)||!in(t.brake_balance,r.brake_balance_min,r.brake_balance_max)||!in(t.brake_pressure,r.brake_pressure_min,r.brake_pressure_max)){error="drivetrain or brake value out of range";return false;}
  if(t.rebound_front<t.bump_front||t.rebound_rear<t.bump_rear){error="rebound must not be below bump";return false;}
  if(t.diff_accel<t.diff_decel){error="differential acceleration lock below deceleration lock";return false;}
  error.clear(); return true;
}
}
