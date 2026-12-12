# Third-party notices — ATLAS-D.B.P

In-app title: Third-party notices

The paragraphs below are the same text shown offline in Settings.

## Draft status

Draft date 12 December 2026. This is an engineering compliance draft for ATLAS-D.B.P version 0.1.0. It is not legal advice and is not in force until the rights holder reviews it with qualified counsel, fills every placeholder, and publishes it.

Notices below are taken from package.json, package-lock.json, and the LICENSE files in node_modules for those direct dependencies. Transitive packages are not listed. Versions are the lockfile resolutions on 12 December 2026.

## This repository

expo-atlas-engine is not a third-party package. It is modules/atlas-engine inside this repository. The C++17 engine under third_party/atlas-engine uses the C++ standard library only and does not vendor another math library. This repository does not include a root LICENSE file, so neither the app nor the engine is offered here under an open-source license. Platform C++ runtimes supplied by a store build’s toolchain are not copied into this repository and are not relicensed by this notice.

## Direct runtime dependencies

@expo/metro-runtime 58.0.19, MIT, copyright 2015-present 650 Industries, Inc. (aka Expo).

@react-native-async-storage/async-storage 2.2.0, MIT, copyright 2015-present, Facebook, Inc.

expo 58.0.0, MIT, copyright 2015-present 650 Industries, Inc. (aka Expo).

expo-dev-client 58.0.22, MIT, copyright 2015-present 650 Industries, Inc. (aka Expo).

react 19.3.0, MIT, copyright Meta Platforms, Inc. and affiliates.

react-dom 19.3.0, MIT, copyright Meta Platforms, Inc. and affiliates.

react-native 0.88.0, MIT, copyright Meta Platforms, Inc. and affiliates.

react-native-web 0.21.4, MIT, copyright Nicolas Gallagher and copyright Meta Platforms, Inc. and affiliates.

## Development-only dependencies

These are used to typecheck and compile. They are not the app’s data services. @types/react 19.3.3, MIT, copyright Microsoft Corporation. typescript 5.9.3, Apache License 2.0, as shipped in node_modules/typescript/LICENSE.txt.

## MIT and Apache text

MIT dependencies are licensed under the MIT license reproduced in each package’s LICENSE file: use, copy, modification, and distribution are permitted, and the copyright and permission notice must be included with substantial portions. TypeScript is licensed under the Apache License 2.0 reproduced in its LICENSE.txt, including the patent and redistribution terms in that file. The full license texts ship inside node_modules and are not rewritten here.

Placeholder block: [OWNER TO FILL: legal entity name, contact email, support URL, governing jurisdiction]
