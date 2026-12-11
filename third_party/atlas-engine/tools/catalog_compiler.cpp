#include "../src/m3_catalog_store/catalog.hpp"
#include <fstream>
#include <iostream>
int main(int argc,char**argv){if(argc!=3){std::cerr<<"usage: catalog_compiler input.json output.atc\n";return 2;}std::ifstream f(argv[1],std::ios::binary);std::string s((std::istreambuf_iterator<char>(f)),{});atlas::m3::Catalog c;std::string e;if(!atlas::m3::load_json(s,c,e)){std::cerr<<e<<"\n";return 1;}std::vector<std::uint8_t>b;if(!atlas::m3::write_binary(c,b,e)){std::cerr<<e<<"\n";return 1;}std::ofstream o(argv[2],std::ios::binary);o.write(reinterpret_cast<const char*>(b.data()),static_cast<std::streamsize>(b.size()));return o?0:1;}
