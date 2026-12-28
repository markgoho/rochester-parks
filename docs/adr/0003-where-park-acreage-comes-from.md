# ADR-0003: Where Park acreage comes from

- **Status**: Accepted
- **Date**: 2026-09-18

## Context

The `acres` field came from two sources. Town and county Parks took it from the Google Sheets park database (`docs/park-database-sync-audit.md`). City Parks took it from the City of Rochester's `Hosted/Parks_Open_Space_Points` GIS layer (#60). Nobody knows how the park database got its figures.

The crawl in #66 read the official page of each Park. 89 official pages give a size. For 29 Parks, the official figure differs from ours by more than 10% (#67). Braddock Bay Park is 1753.11 acres in the park database and 375 on the Town of Greece page.

The `by-size` pages (ADR-0001) sort on this field, so the source changes the order.

## Decision

**For acres, the official page of the Park has priority, for every kind of Park.** The order of sources is:

1. The official page of the Park (town, county, city or New York State), when it gives a number or a range. For a range, use the low end.
2. A town-wide plan that the town publishes, such as a park plan or a master plan, for a town Park.
3. The park database, for a town, county or state Park.
4. The city GIS layer, for a city Park.

A lower source fills the field only when no higher source gives a figure. The figure is written as the official page gives it, with no added precision.

The park database sync already uses this rule for a Park name: the official page has priority over the park database.

## Consequences

- All 89 Parks with an official figure now use it. 72 figures changed, 6 Parks got a figure for the first time, and 11 figures were already the same.
- Some official figures are rounded, or give only the developed part of a Park. Braddock Bay Park drops from 1753.11 to 375 acres, and it moves down its `by-size` page. We accept this. The official figure is the one the Park's owner publishes.
- The parks.ny.gov pages for Hamlin Beach State Park and Irondequoit Bay State Marine Park give no size (checked 2026-09-18). Both Parks keep the park database figure until an official figure appears.
- The front matter can now record the source of a figure, in `acresSource`: `official page`, `town plan`, `park database` or `city GIS layer`, matching the order above. It is optional; none of the 227 Parks that had `acres` before this decision carry it, and nothing backfills them.
- Every process that writes `acres` also writes `acresSource`. A Park with no `acresSource` gets one the next time a sync or crawl writes its `acres`.
- A sync must read `acresSource` before it writes `acres`. It must not overwrite a figure whose `acresSource` is `official page` or `town plan` with a `park database` or `city GIS layer` figure. A Park with no `acresSource` is treated as before: the sync reads the official page itself before writing.
- Added 2026-12-27 (#152, #161): the town plan as a source, and the low end of a range. Five Perinton Parks (Egypt Park, Garnsey Road Arboretum, Potter Park, Spring Lake Park and Ayrault Boat Launch) now use the town's 2019 Park Plan, because their own pages give no size. Frisbee Hill Park goes from 36.76 to 90 acres, because the Town of Greece page says "approximately 90-100 acres".
