#pragma once
#include <cstdint>
#include <string>
#include <vector>
namespace atlas::m3 {
struct SourceRef { std::string name; std::string url; };
struct VehicleRecord { std::string id, make, model, category; std::vector<SourceRef> sources; std::string raw_fields; };
struct Catalog { std::string game, version, patch; std::vector<VehicleRecord> vehicles; };
bool load_json(const std::string& text, Catalog& out, std::string& error);
bool write_binary(const Catalog& c, std::vector<std::uint8_t>& out, std::string& error);
bool load_binary(const std::uint8_t* data, std::size_t size, Catalog& out, std::string& error);
bool load_embedded(Catalog& out, std::string& error);
}
