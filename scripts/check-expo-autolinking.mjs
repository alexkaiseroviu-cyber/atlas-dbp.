import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function resolve(platform) {
  const raw = execFileSync('npx', ['expo-modules-autolinking', 'resolve', '--platform', platform, '--json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return JSON.parse(raw);
}

const android = resolve('android');
const androidModule = android.modules.find(item => item.packageName === 'expo-atlas-engine');
assert.ok(androidModule, 'expo-atlas-engine is missing from Android autolinking');
assert.ok(androidModule.projects.some(project => project.modules.some(item => item.classifier === 'expo.modules.atlasdbp.AtlasDBPEngineModule')),
  'Android Expo module class is missing from autolinking output');

const apple = resolve('apple');
const appleModule = apple.modules.find(item => item.packageName === 'expo-atlas-engine');
assert.ok(appleModule, 'expo-atlas-engine is missing from Apple autolinking');
assert.ok(appleModule.modules.some(item => item.class === 'AtlasDBPEngineModule'),
  'iOS Expo module class is missing from autolinking output');
assert.ok(appleModule.pods.some(item => item.podName === 'ExpoAtlasEngine'),
  'iOS CocoaPods spec is missing from autolinking output');

console.log('Expo autolinking verified: Android JNI/Expo module and iOS Swift/Objective-C++ pod are discovered.');
