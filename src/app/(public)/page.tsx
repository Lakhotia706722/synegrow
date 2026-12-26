import { HeroSection } from "./_sections/hero";
import { TrustedBySection } from "./_sections/trusted-by";
import { ServicesSection } from "./_sections/services";
import { HowItWorksSection } from "./_sections/how-it-works";
import { LiveDemoSection } from "./_sections/live-demo";
import { PlatformFeaturesSection } from "./_sections/platform-features";
import { CoverageSection } from "./_sections/coverage";
import { PricingSection } from "./_sections/pricing";
import { IntegrationsSection } from "./_sections/integrations";
import { FaqSection } from "./_sections/faq";
import { CtaSection } from "./_sections/cta";

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <TrustedBySection />
      <ServicesSection />
      <HowItWorksSection />
      <LiveDemoSection />
      <PlatformFeaturesSection />
      <CoverageSection />
      <PricingSection />
      <IntegrationsSection />
      <FaqSection />
      <CtaSection />
    </>
  );
}
