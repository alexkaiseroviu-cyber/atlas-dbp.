package com.bespokeperformance.atlasdbp

import android.content.Context
import android.media.AudioManager
import android.media.ToneGenerator
import android.view.HapticFeedbackConstants
import android.view.View

object AtlasFeedback {
    private val toneGenerator: ToneGenerator? by lazy {
        runCatching { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 45) }.getOrNull()
    }

    fun selection(view: View, context: Context) {
        if (preferences(context).getBoolean("haptics", true)) {
            view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
        }
    }

    fun success(view: View, context: Context) {
        if (preferences(context).getBoolean("haptics", true)) {
            view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        }
        sound(context, ToneGenerator.TONE_PROP_ACK)
    }

    fun warning(view: View, context: Context) {
        if (preferences(context).getBoolean("haptics", true)) {
            view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        }
        sound(context, ToneGenerator.TONE_PROP_NACK)
    }

    private fun sound(context: Context, tone: Int) {
        if (preferences(context).getBoolean("system_sfx", true)) {
            toneGenerator?.startTone(tone, 100)
        }
    }

    private fun preferences(context: Context) =
        context.getSharedPreferences("atlas_preferences", Context.MODE_PRIVATE)
}
