export type Layout =
  | 'home'
  | 'default-list'
  | 'default-single'
  | 'park-list'
  | 'park-single'
  | 'trail-single';

export interface PageLink {
  title: string;
  url: string;
}

/**
 * One `h2` topic heading on a Park page, listed in its page navigation
 * (ADR-0007). `id` matches the heading's `id`, so the link is `#{id}`.
 */
export interface Topic {
  id: string;
  title: string;
}

/**
 * What the site can honestly say about a park, derived from its own content.
 * Nothing here is authored by hand; all three flags follow from the markdown.
 */
export interface ParkStatus {
  /** A write-up of WRITTEN_WORD_FLOOR words or more. */
  written: boolean;
  /** An `amenities` list in the front matter. */
  inventoried: boolean;
  /** At least one image in the body. */
  photographed: boolean;
}

/** A postal address, as far as the front matter records one. */
export interface ParkAddress {
  streetAddress?: string;
  addressLocality?: string;
  addressRegion?: string;
  postalCode?: string;
}

/**
 * An off-site page about a park. The front matter keeps these as a bare list
 * of URLs, so the label says what each one is.
 */
export interface ParkLink {
  url: string;
  label: string;
}

/**
 * Which source set a Park's `acres` figure, in ADR-0003's priority order:
 * the official page beats a town plan, which beats the park database, which
 * beats the city GIS layer.
 */
export type AcresSource =
  | 'official page'
  | 'town plan'
  | 'park database'
  | 'city GIS layer';

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

/**
 * A time set by the sun, not the clock. Each is its own time: sunset comes
 * before dusk and dawn before sunrise, so the word the official page uses is
 * kept.
 */
export type SunWord = 'dawn' | 'sunrise' | 'sunset' | 'dusk';

/** A US holiday the build can turn into a date for any year. */
export type Holiday =
  | "New Year's Day"
  | 'Martin Luther King Jr. Day'
  | "Presidents' Day"
  | 'Memorial Day'
  | 'Juneteenth'
  | 'Independence Day'
  | 'Labor Day'
  | 'Columbus Day'
  | 'Veterans Day'
  | 'Thanksgiving'
  | 'Christmas Eve'
  | 'Christmas'
  | "New Year's Eve";

/**
 * One end of a season: a named holiday, or a month and day such as
 * 'April 21'. A season comes back each year.
 */
export type SeasonEnd = Holiday | string;

/**
 * One line of opening hours, in schema.org's names. `opens` is optional
 * because some official pages give only a closing time. An entry has either
 * a `season` or a `validFrom` / `validThrough` window, or neither.
 */
export interface OpeningHours {
  dayOfWeek: DayOfWeek[];
  /** 'HH:MM' or a sun word. */
  opens?: string;
  /** 'HH:MM' or a sun word. */
  closes?: string;
  season?: { from: SeasonEnd; through: SeasonEnd };
  /** ISO date. */
  validFrom?: string;
  /** ISO date. */
  validThrough?: string;
}

/** The schema.org types a Facility can take. */
export type FacilityType =
  | 'SportsActivityLocation'
  | 'EventVenue'
  | 'IceSkatingRink'
  | 'PublicSwimmingPool'
  | 'Zoo'
  | 'Beach'
  | 'Playground'
  | 'CivicStructure';

/**
 * How the public rents a Facility. A fee is not here on purpose: a fee changes
 * more often than the site is built, so the page gives the way to book and the
 * season, and the booking page gives the price. See `CONTEXT.md`.
 */
export interface FacilityRental {
  /** The page that takes a booking. */
  url?: string;
  /** The telephone number that takes a booking, as the source prints it. */
  phone?: string;
  /**
   * The season the Facility is rented in, printed as the source gives it, for
   * example 'Early May to early October'. This is words, not a window: a
   * season of hours is a `from` and `through` pair the build turns into real
   * dates, and a source rarely dates a rental season that closely.
   */
  season?: string;
}

/**
 * A named place inside a Park that keeps its own hours, or that the public
 * rents. A rented Facility often has no public hours at all.
 */
export interface Facility {
  name: string;
  type: FacilityType;
  /** Absent when the Facility keeps no hours of its own. */
  openingHours?: OpeningHours[];
  closedOn?: Holiday[];
  /** Its own place inside the Park, so a map of the Park can show it. */
  geo?: { latitude: number; longitude: number };
  /** How the public rents it, when the public can. */
  rental?: FacilityRental;
  /**
   * What is inside the Facility, in the Park's amenity names. These add to the
   * Park's own `amenities` and never replace them: the finder filters on the
   * Park's list only (#156).
   */
  amenities?: string[];
}

/** A content page's raw frontmatter, as `gray-matter` parses it. */
export interface FrontMatter {
  title?: string;
  description?: string;
  type?: string;
  address?: Record<string, string>;
  geo?: { latitude?: number; longitude?: number };
  image?: string;
  sameAs?: string[];
  openingHours?: OpeningHours[];
  closedOn?: Holiday[];
  facilities?: Facility[];
  hoursCheckedOn?: string;
  telephone?: string;
  amenities?: string[];
  /** Park size in acres. ADR-0003 ranks the sources. */
  acres?: number;
  /** Which source set `acres`. ADR-0003 ranks the sources. */
  acresSource?: AcresSource;
  /** Whether the Park is a Planned Park. See CONTEXT.md and ADR-0006. */
  planned?: boolean;
  /** Whether the Park is a Former Park. See CONTEXT.md and ADR-0010. */
  former?: boolean;
  /**
   * The government that takes bookings for the Parks in this section, for
   * the comment area's notice. Only a section index that holds Park pages
   * carries it; a Park takes its section's link. It is one link for the
   * whole section: a Facility's own rental link stays in its Facility.
   */
  reservations?: ReservationLink;
  /**
   * `false` closes the comment form on this page; absent means open. It
   * cannot open a page kind that takes no Comments (#212).
   */
  comments?: boolean;
}

/** The government that takes bookings for a section's Parks, and its page. */
export interface ReservationLink {
  name: string;
  url: string;
}

/** Park facts a list or detail page can show without re-reading the markdown. */
export interface ParkMeta {
  /** Normalised amenity names, sorted. */
  amenities: string[];
  /** Body words, excluding embeds and image syntax. */
  wordCount: number;
  photoCount: number;
  /**
   * How many Comments the Park List counts for this page (#260): every
   * reader Comment and reader Reply, leaving out every `owner` one.
   */
  commentCount: number;
  /** The photo a park card shows, site-relative. Absent when there is none. */
  photo?: string;
  status: ParkStatus;
  /** Where the park is, when the front matter says. Used to plot it on a map. */
  geo?: { latitude: number; longitude: number };
  /** Park size in acres, when the front matter says. An authored fact. */
  acres?: number;
  /** Which source set `acres`, when the front matter records one. */
  acresSource?: AcresSource;
  /** Where the park is, in words. */
  address?: ParkAddress;
  /** Off-site pages about the park, labelled. Empty when there are none. */
  links: ParkLink[];
  /** Hours for the grounds, as the official page gives them. */
  openingHours?: OpeningHours[];
  /** Holidays the grounds close. */
  closedOn?: Holiday[];
  /** Places inside the Park that keep their own hours, or that the public rents. */
  facilities?: Facility[];
  /** ISO date the hours were last checked against the official page. */
  hoursCheckedOn?: string;
  /** The section a park belongs to, e.g. "Greece" or "Monroe County". */
  section: PageLink;
  /**
   * Whether this is a Former Park: a Park a government has since
   * decommissioned, closed for good or built over (CONTEXT.md, ADR-0010).
   * An authored fact, not derived from the markdown like `ParkStatus`.
   */
  former: boolean;
  /**
   * Whether this is a Planned Park: a Park an official plan names but that is
   * not open to the public yet (CONTEXT.md, ADR-0006). An authored fact, the
   * same precedent `former` sets. The search index's second line says
   * "Planned" instead of an acreage for one (#320).
   */
  planned: boolean;
}

/**
 * The outline of a Park's grounds (#173), keyed by page URL in
 * `src/lib/park-outlines.ts`. A Park with no outline is simply absent.
 */
export interface ParkOutline {
  /**
   * GeoJSON MultiPolygon coordinates: an array of polygons, each an array of
   * rings (the outer ring first, then any holes), each ring an array of
   * `[longitude, latitude]` points.
   */
  polygons: [number, number][][][];
  source: OutlineSource;
}

/** Where a Park's outline came from. */
export interface OutlineSource {
  /**
   * The ArcGIS layer's own URL (not its `/query` endpoint), or
   * https://www.openstreetmap.org for a way drawn from OpenStreetMap.
   */
  layer: string;
  /** The feature ids that were joined into the outline, sorted. */
  ids: string[];
  /** ISO date the layer was queried. */
  fetched: string;
  /** True when `scripts/park-outline-picks.ts` chose this by hand. */
  picked?: true;
}

/** What the facts panel shows for one set of hours. */
export interface HoursView {
  /** The hours in effect today, one line each. */
  lines: string[];
  /** The next change, when one is coming. */
  note?: string;
  /** The holidays it closes. */
  closedOn?: string;
}

/**
 * What the facts panel shows for a Curfew: a law that closes the grounds for
 * fixed hours but gives no opening hours (CONTEXT.md).
 */
export interface CurfewView {
  /** When the grounds are closed, as printed: "Closed 10 p.m. to 6 a.m.". */
  closed: string;
  /** The law that closes them, as the line names and links it. */
  law: { name: string; url: string };
}

/** A Park's hours as the facts panel shows them. */
export interface ParkHours {
  /** Undefined when the grounds have no recorded hours. */
  grounds?: HoursView;
  /** Present only when the grounds have no recorded hours of their own. */
  curfew?: CurfewView;
  facilities: (HoursView & { name: string })[];
  /** When the hours were last checked, as printed. */
  checkedOn?: string;
}

/** A child of a section. Parks carry their metadata so lists can show it. */
export interface ChildLink extends PageLink {
  park?: ParkMeta;
  /**
   * On a card page only, for a Park with no photo: its outline in the county
   * map space, which its card draws in place of the photo (#291). No other
   * list carries it, since no other list draws it.
   */
  outline?: string[];
}

/** A rendered content page, as returned by the catch-all route's load. */
export interface Page extends PageLink {
  description: string;
  layout: Layout;
  /**
   * How `children` is ordered. Absent means by title, the default everywhere.
   * `'size'` marks the prerendered largest-first view of a park section.
   * `'neighborhood'` marks the city section's view grouped by Neighborhood.
   * Its `children` stay in title order; the layout groups them.
   */
  order?: 'size' | 'neighborhood';
  /**
   * The name of the section list's own share card, under `/og/`. A second
   * ordering of the section carries its section's.
   */
  shareCard?: string;
  /**
   * How a park list shows its parks. Absent means the cards (#307).
   * `'table'` marks the prerendered table view of an ordering, one level
   * below it.
   */
  view?: 'table';
  /**
   * On a park list, the section the parks belong to, named the short way.
   * A second ordering is still the same section, so the layout reads the
   * town, the place name and the link to the other ordering from here
   * rather than from its own URL.
   */
  section?: PageLink;
  /**
   * The page this one duplicates, when it is a second ordering of a section.
   * Search engines are told to prefer that page over this one.
   */
  canonical?: string;
  html: string;
  /** Child pages and sections, sorted by title. Excludes Former Parks. */
  children: ChildLink[];
  /**
   * On a park list, the section's Former Parks, listed separately (ADR-0010).
   * Present only where a section holds at least one.
   */
  formerParks?: ChildLink[];
  /** Home first, then each ancestor section. */
  ancestors: PageLink[];
  jsonLd: object[];
  /** Present on Park pages only. */
  park?: ParkMeta;
  /**
   * Present on Trail pages only. The same shape as a Park's facts: a Trail
   * shows what a Park page shows where it applies (ADR-0006), but it is
   * never a Park, so it carries its own field rather than reusing `park`.
   */
  trail?: ParkMeta;
  /**
   * Present on a Park or Trail page that has an outline: the outline in the
   * county map space, one path per polygon (#173). Not on `ParkMeta`, so a
   * list of Parks does not carry every outline. A card page carries the
   * outlines its cards draw on `ChildLink.outline`.
   */
  outline?: string[];
  /** Present on Park and Trail pages: the hours, resolved against the build date. */
  hours?: ParkHours;
  /** Present on the home page only. */
  summary?: SiteSummary;
  /** The parks either side of this one in its section, by title. */
  neighbours?: { previous?: PageLink; next?: PageLink };
  /**
   * Present on Park and Trail pages: the page navigation's topics, already
   * reduced to `[]` unless there are two or more (ADR-0007).
   */
  topics?: Topic[];
  /**
   * Present on the pages that take Comments: Park pages, Trail pages and Blog
   * posts (#212). Absent everywhere else, so no other page shows the area.
   */
  commentArea?: CommentArea;
  /**
   * Present on a "Trails" sub-page of a Park (#320): the Park it belongs to,
   * carried so the search index can title the result "Trails, <Park>" and
   * give it the Park's own second line, without every layout re-deriving a
   * Park's whole line for itself. `outline` is the Park's, for the result's
   * picture (#341).
   */
  trailsOf?: { title: string; park: ParkMeta; outline?: string[] };
}

/**
 * One Approved Comment as a page shows it. Only what a reader may see: no
 * email, Subject, flags or state.
 */
export interface PageComment {
  id: string;
  /** The author as they signed. Not shown for an owner Comment. */
  name: string;
  /** Plain text; line breaks are kept and URLs stay text. */
  body: string;
  /** ISO date, `YYYY-MM-DD`. */
  created: string;
  /** Written by the site owner: signed "Rochester Parks" under an orange rule. */
  owner: boolean;
}

/** A top-level Comment with its Replies. A Reply never has a Reply. */
export interface CommentWithReplies extends PageComment {
  replies: PageComment[];
}

/** What the comment area at the end of a page shows. */
export interface CommentArea {
  /** The page's path, which the form posts back so the reader returns here. */
  page: string;
  /**
   * HMAC-SHA256 of `page` with the site's key, which the Function checks
   * (#24). Empty in dev and CI, where the build has no key.
   */
  token: string;
  /** Whether the form shows. `comments: false` in front matter closes it. */
  open: boolean;
  /**
   * Who takes bookings, for the notice. Only on a Park page whose section
   * has a `reservations` link; the notice falls back to the all-parks list.
   */
  reservations?: ReservationLink;
  /** Approved Comments, oldest first, each with its Replies oldest first. */
  comments: CommentWithReplies[];
}

/** One row of the prerendered index the finder filters in the browser. */
export interface ParkIndexEntry extends PageLink {
  section: string;
  sectionUrl: string;
  amenities: string[];
  written: boolean;
  photographed: boolean;
  acres?: number;
}

/** Totals for the home page, so it never has to state a number by hand. */
export interface SiteSummary {
  parks: number;
  written: number;
  inventoried: number;
  photographed: number;
  amenities: { name: string; count: number }[];
  sections: { title: string; url: string; count: number }[];
}

/** What the finder needs, built once and served as static JSON. */
export interface ParkIndex {
  parks: ParkIndexEntry[];
  /** Every amenity in use, with how many parks record it, most common first. */
  amenities: { name: string; count: number }[];
  /** Every section with at least one park, most parks first. */
  sections: { title: string; url: string; count: number }[];
  /** Parks with no amenity list at all — the ones no filter can reach. */
  unreachable: number;
}
