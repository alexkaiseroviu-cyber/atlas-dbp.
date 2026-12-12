#pragma once
#include <string>
#include "../m14_tune_composer/phase2.hpp"
namespace atlas::serializer {
struct ShareTune { std::string game, car_id, engine_version, catalog_version; atlas::phase2::Tune tune; };
bool encode(const ShareTune&,std::string& out,std::string& error);
bool decode(const std::string&,ShareTune&,std::string& error);
}
