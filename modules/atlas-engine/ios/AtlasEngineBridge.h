#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface AtlasEngineBridge : NSObject
+ (NSDictionary<NSString *, id> *)capabilitiesForGame:(NSInteger)game;
+ (NSDictionary<NSString *, id> *)composeGripStreetForGame:(NSInteger)game
                                                    input:(NSDictionary<NSString *, NSNumber *> *)input
                                    requireVerifiedRanges:(BOOL)requireVerifiedRanges;
+ (NSDictionary<NSString *, id> *)recommendTune:(NSDictionary<NSString *, id> *)args;
+ (NSDictionary<NSString *, id> *)analyzeGearingForGame:(NSInteger)game
                                                  input:(NSDictionary<NSString *, NSNumber *> *)input;
@end

NS_ASSUME_NONNULL_END
