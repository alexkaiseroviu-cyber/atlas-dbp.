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
+ (NSDictionary<NSString *, id> *)engineeringEvalOp:(NSInteger)op
                                             values:(NSArray<NSNumber *> *)values
                                             states:(NSArray<NSNumber *> *)states;
@end

NS_ASSUME_NONNULL_END
