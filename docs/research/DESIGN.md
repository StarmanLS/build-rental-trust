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

## Soft colour (chosen by the owner: designs 3 and 1 together)
- Tasks and key figures get a tint. Records stay white with a thin border.
- Pink: money to pay. Yellow: dates, repairs, reviews. Blue: papers, photos, messages. Green: homes and settled things.
- Overdue labels are red-pink, not the same yellow as "Due soon".
