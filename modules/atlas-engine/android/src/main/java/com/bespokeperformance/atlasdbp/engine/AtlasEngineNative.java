package com.bespokeperformance.atlasdbp.engine;

public final class AtlasEngineNative {
  static {
    System.loadLibrary("atlas_engine_jni");
  }

  private AtlasEngineNative() {}

  public static native String nativeCapabilities(int game);
  public static native String nativeComposeGripStreet(int game, double[] input, int flags);
  public static native String nativeRecommendTune(
      int game,
      int discipline,
      double[] vehicle,
      int hasCg,
      double cgHeight,
      int hasTemps,
      double tempFront,
      double tempRear,
      int hasSpeed,
      double targetSpeed,
      int hasRedline,
      double redline,
      int gearCount,
      int upgradeCompatibility,
      int flags,
      int hasBaseline,
      double[] baselineValues,
      int[] baselineHasValue
  );
  public static native String nativeAnalyzeGearing(int game, double[] input);
  public static native String nativeEngineeringEval(int op, double[] values, int[] states);
}
