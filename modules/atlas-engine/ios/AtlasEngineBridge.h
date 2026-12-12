#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface AtlasEngineBridge : NSObject
+ (NSDictionary<NSString *, id> *)capabilitiesForGame:(NSInteger)game;
+ (NSDictionary<NSString *, id> *)composeGripStreetForGame:(NSInteger)game
                                                    input:(NSDictionary<NSString *, NSNumber *> *)input
                                    requireVerifiedRanges:(BOOL)requireVerifiedRanges;
@end

NS_ASSUME_NONNULL_END
