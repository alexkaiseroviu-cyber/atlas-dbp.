package com.bespokeperformance.atlasdbp.engine;

public final class AtlasEngineNative {
  static {
    System.loadLibrary("atlas_engine_jni");
  }

  private AtlasEngineNative() {}

  public static native String nativeCapabilities(int game);
  public static native String nativeComposeGripStreet(int game, double[] input, int flags);
}
