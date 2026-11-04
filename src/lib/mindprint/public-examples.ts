/**
 * Public, illustrative Mindprint examples.
 * Every historical or professional fact is supported by the listed source.
 * These are editorial walkthroughs, not psychological assessments or scans
 * of a person's private LinkedIn information.
 */
export type PublicExample = {
  slug: string;
  name: string;
  category: string;
  headline: string;
  portrait: string;
  portraitFallback?: string;
  portraitCredit: string;
  introduction: string;
  company: string;
  education: string[];
  experience: string[];
  lenses: Array<{ lens: string; observation: string; evidence: string }>;
  sources: Array<{ label: string; url: string }>;
};
export const PUBLIC_EXAMPLES: PublicExample[] = [
  {
    slug: "alex-hormozi", name: "Alex Hormozi", category: "Growth & offers",
    headline: "Entrepreneur, investor, author · Acquisition.com",
    portrait: "https://www.acquisition.com/hs-fs/hubfs/alexphoto-1.jpg?height=1200&name=alexphoto-1.jpg&width=1200",
    portraitFallback: "https://da32ev14kd4yl.cloudfront.net/versioned/master/images/alex-hormozi.jpg",
    portraitCredit: "Photo: Acquisition.com",
    introduction: "A public-source demonstration of how an entrepreneur explains offers, customer acquisition, and scalable business models.",
    company: "Acquisition.com",
    education: ["Vanderbilt University — BS in Human & Organizational Development, according to his official biography."],
    experience: [
      "Founded and operated gyms before developing Gym Launch.",
      "Co-founded Acquisition.com with Leila Hormozi.",
      "Published books about offers, lead generation, and business monetization."
    ],
    lenses: [
      { lens: "Language", observation: "The public book lineup frames complex growth questions as offers, leads, and money models.", evidence: "Acquisition.com — books and company biography" },
      { lens: "Communication", observation: "Educational content uses explicit business questions and practical frameworks.", evidence: "Acquisition.com — official profile" },
      { lens: "Decisions", observation: "His published business timeline documents a shift from operating locations to licensing and investing.", evidence: "Acquisition.com — career timeline" },
      { lens: "Trust", observation: "His biography offers specific business milestones that readers can independently investigate.", evidence: "Acquisition.com — official biography" },
      { lens: "Priorities", observation: "The public-facing material emphasizes customer acquisition, monetization, and business education.", evidence: "Acquisition.com — public website" },
      { lens: "Contradictions", observation: "No defensible contradiction can be established from the limited sources used in this example.", evidence: "Additional dated, attributable statements needed" },
    ],
    sources: [
      { label: "Official biography — Acquisition.com", url: "https://www.acquisition.com/bio-alex" },
      { label: "Alex Hormozi — official overview", url: "https://www.acquisition.com/about-alex-hormozi-acquisition" },
      { label: "Books — Acquisition.com", url: "https://www.acquisition.com/books" },
    ],
  },
  {
    slug: "codie-sanchez", name: "Codie Sanchez", category: "Ownership & investing",
    headline: "Entrepreneur, investor, author · Contrarian Thinking",
    portrait: "https://mastersofscale.com/wp-content/uploads/2024/10/RR_CodieSanchez_colorcutout-800x627.webp",
    portraitFallback: "https://s.hdnux.com/photos/01/54/77/47/28572124/3/1920x0.jpg",
    portraitCredit: "Photo: Masters of Scale",
    introduction: "A public-source demonstration of how a founder communicates business ownership, financial education, and contrarian investing.",
    company: "Contrarian Thinking",
    education: ["Arizona State University — BA (journalism), according to her official biography.", "Georgetown University — MBA; ESADE and Fundação Getúlio Vargas — master’s studies, as stated in Contrarian Thinking’s official press biography."],
    experience: [
      "Began her career in journalism before moving into finance.",
      "Joined Vanguard in 2008, according to her official biography.",
      "Built the Contrarian Thinking business and educational platform."
    ],
    lenses: [
      { lens: "Language", observation: "Public messaging repeatedly contrasts conventional investing with overlooked Main Street businesses.", evidence: "Codie Sanchez — official about page" },
      { lens: "Communication", observation: "Her biography presents the move from journalism to finance as a narrative about ownership and opportunity.", evidence: "Codie Sanchez — official about page" },
      { lens: "Decisions", observation: "A documented career transition connects investigative reporting with financial services and entrepreneurship.", evidence: "Codie Sanchez — official about page" },
      { lens: "Trust", observation: "Her career chronology provides checkable organizations and credentials, rather than an inferred personality score.", evidence: "Codie Sanchez — official about page" },
      { lens: "Priorities", observation: "Her public material emphasizes ownership, financial literacy, and smaller established businesses.", evidence: "Codie Sanchez — official about page" },
      { lens: "Contradictions", observation: "This source sample does not establish conflicting dated positions.", evidence: "Additional independent and dated statements needed" },
    ],
    sources: [{ label: "Official biography — Codie Sanchez", url: "https://codiesanchez.com/about/" }, { label: "Official press biography — Contrarian Thinking", url: "https://www.contrarianthinking.co/press" }],
  },
  {
    slug: "gary-vaynerchuk", name: "Gary Vaynerchuk", category: "Media & attention",
    headline: "Chairman of VaynerX · CEO of VaynerMedia and VeeFriends",
    portrait: "https://assets.entrepreneur.com/content/3x2/2000/20170518183800-gary-vaynerchuk-hero1.jpeg",
    portraitFallback: "https://imageio.forbes.com/specials-images/imageserve/5a3407f64bbe6f192f088338/0x0.jpg?crop=1364%2C1364%2Cx205%2Cy130%2Csafe&fit=bounds&format=jpg&height=416&width=416",
    portraitCredit: "Photo: Entrepreneur",
    introduction: "A public-source demonstration of business communication centered on audiences, cultural trends, and changing consumer attention.",
    company: "VaynerMedia / VaynerX",
    education: [],
    experience: [
      "Helped grow his family's Wine Library retail and online business.",
      "Launched Wine Library TV in 2006.",
      "Founded VaynerMedia and developed VaynerX and VeeFriends."
    ],
    lenses: [
      { lens: "Language", observation: "His public-facing language often centers on attention, culture, branding, and entrepreneurship.", evidence: "Gary Vaynerchuk — official website" },
      { lens: "Communication", observation: "His published career timeline shows extensive use of online video, books, and public speaking.", evidence: "Gary Vaynerchuk — official biography" },
      { lens: "Decisions", observation: "The documented transition from wine retail to digital video and an agency is an observable business sequence.", evidence: "Gary Vaynerchuk — official biography" },
      { lens: "Trust", observation: "Public biographies identify named ventures and dates that readers can evaluate.", evidence: "Gary Vaynerchuk — official press kit" },
      { lens: "Priorities", observation: "The company's public narrative emphasizes audience attention and brand relevance.", evidence: "Gary Vaynerchuk — official press kit" },
      { lens: "Contradictions", observation: "No reliable contradiction follows merely from a change in business focus across years.", evidence: "Additional dated source comparison needed" },
    ],
    sources: [
      { label: "Official press biography", url: "https://garyvaynerchuk.com/press/" },
      { label: "Official biography and timeline", url: "https://garyvaynerchuk.com/biography/" },
      { label: "Official website", url: "https://garyvaynerchuk.com/" },
    ],
  },
  {
    slug: "justin-welsh", name: "Justin Welsh", category: "Systems & solo business",
    headline: "Solopreneur, educator, creator",
    portrait: "https://personaliposummit.com/assets/speaker-justin-welsh-DYp4Rfnc.jpg",
    portraitFallback: "https://images.indiehackers.com/post-images/cdde66ca92/vOqaQ3DJwYRP8MNEjUOSMger71w1/1c86538f-6823-7d17-1e51-0c137dadf31c.png?ts=1663187804034&w=1200",
    portraitCredit: "Photo: Personal IPO Summit",
    introduction: "A public-source demonstration of how a creator describes a shift from high-growth executive work to a one-person education business.",
    company: "Justin Welsh (independent business)",
    education: [],
    experience: [
      "Worked on the growth of two companies he describes as reaching billion-dollar valuations.",
      "Moved from executive work into an independent one-person business.",
      "Publishes educational materials about developing and monetizing professional expertise."
    ],
    lenses: [
      { lens: "Language", observation: "His self-description focuses on skills, online businesses, and deliberate business design.", evidence: "Justin Welsh — official about page" },
      { lens: "Communication", observation: "Public materials organize offers into newsletter, courses, and sponsorships.", evidence: "Justin Welsh — official about page" },
      { lens: "Decisions", observation: "His own biography describes leaving executive work in 2019 and changing his business model.", evidence: "Justin Welsh — official about page" },
      { lens: "Trust", observation: "The example distinguishes self-reported business achievements from independently verified outcomes.", evidence: "Justin Welsh — official about page" },
      { lens: "Priorities", observation: "His website emphasizes helping independent creators package and monetize their expertise.", evidence: "Justin Welsh — official about page" },
      { lens: "Contradictions", observation: "A career change is not itself evidence of contradictory beliefs.", evidence: "Further longitudinal evidence needed" },
    ],
    sources: [
      { label: "Justin Welsh — official about page", url: "https://learn.justinwelsh.me/about" },
      { label: "Interview — Indie Hackers", url: "https://www.indiehackers.com/post/surviving-solopreneurship-an-interview-with-justin-welsh-135k-mo-cdde66ca92" },
    ],
  },
];
export function getPublicExample(slug: string): PublicExample | undefined {
  return PUBLIC_EXAMPLES.find(person => person.slug === slug);
}
