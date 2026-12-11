Pod::Spec.new do |s|
  s.name = 'ExpoAtlasEngine'
  s.version = '0.1.0'
  s.summary = 'Offline ATLAS-D.B.P engine bridge for Expo.'
  s.description = 'Thin Swift and Objective-C++ adapters over the versioned ATLAS-D.B.P C ABI.'
  s.license = { :type => 'Proprietary', :text => 'Source is supplied for ATLAS-D.B.P integration.' }
  s.author = 'Bespoke Performance'
  s.homepage = 'https://github.com/alexkaiseroviu-cyber/atlas-dbp.'
  s.source = { :git => 'https://github.com/alexkaiseroviu-cyber/atlas-dbp..git', :tag => s.version.to_s }
  s.platform = :ios, '17.0'
  s.swift_version = '5.0'
  s.static_framework = true
  s.source_files = '*.{h,m,mm,swift}'
  s.public_header_files = '*.h'
  s.vendored_frameworks = '../../../build/ios/AtlasEngine.xcframework'
  s.dependency 'ExpoModulesCore'
  s.user_target_xcconfig = {
    'OTHER_LDFLAGS[sdk=iphoneos*]' => '$(inherited) -force_load "$(PODS_ROOT)/../../build/ios/AtlasEngine.xcframework/ios-arm64/libatlas_engine.a"',
    'OTHER_LDFLAGS[sdk=iphonesimulator*]' => '$(inherited) -force_load "$(PODS_ROOT)/../../build/ios/AtlasEngine.xcframework/ios-arm64_x86_64-simulator/libatlas_engine.a"'
  }
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'HEADER_SEARCH_PATHS' => '$(inherited) "$(PODS_TARGET_SRCROOT)/../../../third_party/atlas-engine/include"',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17',
    'OTHER_CPLUSPLUSFLAGS' => '$(inherited) -ffp-contract=off'
  }
end
