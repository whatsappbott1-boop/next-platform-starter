#import <UIKit/UIKit.h>

extern "C" void PseHapticTap(void)
{
    static UIImpactFeedbackGenerator *generator;
    if (generator == nil) generator = [[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleMedium];
    [generator impactOccurred];
    [generator prepare];
}
