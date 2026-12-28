# ADR-0007: One page per Park

- **Status**: Accepted, amended by ADR-0011 and #293
- **Date**: 2026-09-18

## Context

We must record the Facilities inside a Park, for example the four lodges at Pineway Ponds Park. Most of these you rent, and they have no public hours. Later a Park can also have Trails inside it, a history and a map of where each thing is. This information can go on the Park page, or on pages of its own under the Park: a Facilities page, a Trails page, a History page.

The content has two facts that apply:

- Most Park pages are short. Of 282 Park pages, the median body is 9 words, 90% have 130 words or fewer, and the longest has 571.
- The Hugo site tried subpages. 4 Parks had 15 of them (`events`, `history`, `photos`, `reservations`, `reviews`, `trails`). 13 had a title and no body. Only the Ellwanger and Barry history had text. The Veterans Memorial Park trails page had one line that promised a later visit.

A reader who searches for "Pineway Ponds lodge rental" lands on the Park page. That page must answer the question.

## Decision

**All information about a Park is on its Park page.** Each topic is an `h2` heading with an `id` on that page. A topic does not get a page of its own.

**The Park page has no page navigation.** A link to a topic from somewhere else, for example `…/pineway-ponds-park/#facilities`, goes directly to that topic.

A topic gets its own page only when it has more content than the Park page can hold, and a reader would go to it directly. That is a new decision when it happens, not the default.

We rejected these alternatives:

- **Subpages for each topic.** Most would hold one line or nothing, as the Hugo subpages did. A reader who wants to rent a lodge would need a second click.
- **A page navigation.** This ADR first gave a Park page with two or more topics an "On this page" list of anchor links. It was built in the side rail and removed in September 2026, to keep the rail to the facts a reader needs in view. On 2026-12-27 we decided not to bring it back in any form (#293). Only 16 of 275 Park pages have two or more topics.

## Consequences

- The 13 empty subpages are removed. The Ellwanger and Barry history moves to a History heading on its Park page. The Veterans Memorial Park trails line has no facts and is removed. Each old URL redirects to its Park page.
- The Facilities topic needs a Facility that can have no hours, with how to rent it and its place in the Park (#77).
- ADR-0011 answers #111: the write-up has no standard set of topics, and tracks no figure per topic.
- #299 removed `big-eddy-park`, a second page for Rotary Park's land in Honeoye Falls. The Big Eddy is a pool of Honeoye Creek inside Rotary Park, and the village lists no park by that name. Its old URL redirects to Rotary Park.
