# The look: icons and words

The owner asked for better icons, less small text, and Airbnb as the model. Seven products and one research group were read. That is fewer than the usual 15, so this part is not finished.

| Source | What it shows | We do |
|---|---|---|
| [Airbnb](https://www.itsnicethat.com/articles/airbnb-app-redesign-140525) | Rounded 3D icons, white page, bold type, big photos | One family of 3D icons, a rounder typeface, photos on home cards |
| [Wise](https://medium.com/transferwise-design/the-making-of-an-icon-f8ed906ec86) | One icon system in place of a mixed set | Five hand-drawn sets removed |
| [Monzo](https://community.monzo.com/t/our-new-custom-icons/147497) | Users disliked washed-out 3D icons | The pale chat bubble was recoloured blue |
| [Revolut](https://news.designrush.com/revolut-brand-refresh-lessons-it-monks) | Keep what people recognise | Logo and coral stay |
| [Avail](https://www.avail.com/blog/whats-new-to-your-avail-tenant-dashboard) | Five steps cut to one | Everything waiting for an answer shows, later dates sit behind "Show all" |
| [Apartments.com](https://www.apartments.com/rental-manager/resources/listing/new-rental-tools-dashboards-and-leases-just-got-better) | Shorter pages on phones | Long lists and review answers are folded |
| [58.com](https://www.besthub.dev/articles/how-58-com-revamped-its-rental-page-to-boost-user-efficiency-3f281295433f) | Duplicate modules joined | Repeated banners and tiles removed |
| [Nielsen Norman Group](https://www.nngroup.com/articles/3-is-of-microcopy/) | Every icon needs a label | Every tab keeps its word |

Rules from here on:
- A page has a title, not a subtitle.
- One short line of help at most, and only where a mistake would cost something.
- Never remove a line that says something is not verified, not real money, or not legal advice. Shorten it.
- Icons come from `public/art` only. Do not draw new ones.
- One icon size for each place: 30 in the menu, 32 in lists, 40 on the role page, 48 when a page is empty. No scenes of several icons.
- Seven text sizes (13, 14, 16, 18, 22, 28, 36) and three corners (8, 12, 16). Nothing moves, except the glow on AI features.

Icons: Microsoft Fluent Emoji 3D, MIT licence. Typeface: Figtree, Open Font Licence. Both are kept in `public/`, so nothing is loaded from another site.

## Sunrise (chosen by the owner, inspired by [Stripe](https://stripe.com/en-my))
- White cards, one thin blue-grey line, navy words, 8 px corners. One patch of colour on a page: the greeting, or the amount to pay.
- Rent months use a circle, not a label. The word shows on hover, tap or keyboard focus, and is always there for screen readers.
- Green [GitHub](https://www.npmjs.com/package/@primer/primitives) `#1f883d` paid: solid on time, a ring with the number of days when delayed (yellow part is full at 30 days), drawn as an exact circle the same size as the others, with the two dates in a small card. Red `#c92a42` overdue. Yellow `#f5b82e` due soon or part paid. Pale grey `#e4e7e1` upcoming.
- The line under each date says the same in words, so colour is never the only sign.
- Why not red with green: two status colours in one mark read as good and bad at once. [Xero](https://www.xero.com/us/explore/best-invoicing-software/) shows paid as paid, [credit reports](https://www.creditkarma.com/credit/i/how-to-read-a-credit-report) mark lateness with a number, and [Carbon](https://www.carbondesignsystem.com/patterns/status-indicator-pattern) pairs a symbol with the colour.
