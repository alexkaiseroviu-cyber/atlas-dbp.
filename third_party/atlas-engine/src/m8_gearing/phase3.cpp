#include "phase3.hpp"
#include "fp_env.hpp"
#include <algorithm>
#include <cmath>
namespace atlas::phase3 {
namespace {
constexpr double pi=3.14159265358979323846; constexpr double kph_to_mps=1000.0/3600.0;
double clamp(double x,double lo,double hi){return x<lo?lo:(x>hi?hi:x);}
double round_step(double x,double s){return std::round(x/s)*s;}
bool in_closed(double x,double lo,double hi){return std::isfinite(x)&&x>=lo&&x<=hi;}

// x^n for small non-negative integer n by repeated multiplication. Uses only IEEE-754 basic
// operations, so the result is bit-identical on every platform (std::pow is not guaranteed to be).
double ipow(double x,int n){double r=1.0;for(int i=0;i<n;++i)r*=x;return r;}

// Common ratio q in (0,1) with q^steps == target, found by bisection. Only multiplication, halving
// and comparison are used; the iteration count is fixed, so the result is fully deterministic.
double geometric_step(double target,int steps){
  double lo=0.0,hi=1.0;
  for(int i=0;i<64;++i){const double mid=lo+(hi-lo)*0.5;if(ipow(mid,steps)<target)lo=mid;else hi=mid;}
  return hi;
}
}
bool solve_gearing(const GearingInput& in,GearingOutput& result,std::string& error){
  if(!in_closed(in.redline_rpm,100.0,100000.0)){error="invalid gearing input: redline_rpm";return false;}
  if(!in_closed(in.tire_diameter_m,0.05,5.0)){error="invalid gearing input: tire_diameter_m";return false;}
  if(!in_closed(in.target_speed_kph,1.0,2000.0)){error="invalid gearing input: target_speed_kph";return false;}
  if(!std::isfinite(in.torque_nm)||in.torque_nm<=0.0||in.torque_nm>100000.0){error="invalid gearing input: torque_nm";return false;}
  if(in.gear_count<2||in.gear_count>8){error="invalid gearing input: gear_count";return false;}
  const double circumference=pi*in.tire_diameter_m; const double wheel_rpm=(in.target_speed_kph*kph_to_mps/circumference)*60.0;
  GearingOutput out{};out.gear_count=in.gear_count;out.final_drive=round_step(clamp(3.90+(in.torque_nm-300.0)/1000.0,2.50,5.00),0.01);
  const double top=clamp(in.redline_rpm/wheel_rpm/out.final_drive,0.60,1.20); const double first=clamp(3.20+(in.torque_nm<350.0?0.35:0.0),2.20,4.00);
  // Geometric progression first -> top: ratio_i = first * q^i with q^(n-1) = top/first.
  const int steps=in.gear_count-1; const double q=geometric_step(top/first,steps);
  for(int i=0;i<in.gear_count;i++){
    const double raw=(i==0)?first:(i==steps?top:first*ipow(q,i));
    out.ratios[i]=round_step(raw,0.01);
    if(i>0&&out.ratios[i]>=out.ratios[i-1])out.ratios[i]=round_step(out.ratios[i-1]-0.01,0.01);
  }
  const double actual_wheel_rpm=in.redline_rpm/(out.final_drive*out.ratios[in.gear_count-1]);out.predicted_top_speed_kph=round_step(actual_wheel_rpm/60.0*circumference/kph_to_mps,0.1);
  for(int i=1;i<in.gear_count;i++){
    if(!(out.ratios[i]>0.0)||out.ratios[i]>=out.ratios[i-1]){error="gear ratios are not strictly descending";return false;}
  }
  if(!std::isfinite(out.predicted_top_speed_kph)){error="non-finite predicted top speed";return false;}
  result=out;error.clear();return true;
}
bool solve_aero(const atlas::phase2::VehicleInput& in,double target_speed_kph,AeroOutput& result,std::string& error){
  if(!atlas::phase2::validate_vehicle(in,error)) return false;
  if(!in_closed(target_speed_kph,1.0,2000.0)){error="invalid aero input: target_speed_kph";return false;}
  AeroOutput out{};
  if(in.adjustable_aero){
    const double speed=target_speed_kph*kph_to_mps; const double total=0.5*1.225*1.20*speed*speed*in.track_m*in.wheelbase_m*0.08; const double front=clamp(in.front_weight_fraction+0.03,0.35,0.65);
    out.active=true;out.front_downforce_n=round_step(total*front,1.0);out.rear_downforce_n=round_step(total*(1.0-front),1.0);
  }
  result=out;error.clear();return true;
}
}
