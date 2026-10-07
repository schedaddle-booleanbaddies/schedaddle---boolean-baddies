import FeatureGallery from "@/components/marketing/FeatureGallery";
import GetStarted from "@/components/marketing/GetStarted";
import Hero from "@/components/marketing/Hero";
import SiteFooter from "@/components/marketing/SiteFooter";
import TopNav from "@/components/marketing/TopNav";

export default function Home() {
  return (
    <>
      <TopNav />
      <main className="flex-1">
        <Hero />
        <FeatureGallery />
        <GetStarted />
      </main>
      <SiteFooter />
    </>
  );
}
