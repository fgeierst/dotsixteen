# r0013 chore(name): names for the project

- **Status:** Open: see what is still to do
- **Date:** 2026-12-25
- **Decisions:** [d0036](../decisions/d0036-name.md)

Checked on 25 December 2026. Finding no match is not legal clearance: a trademark lawyer still has to run a similarity search.

## Why not dotfive

These points come from earlier research and were not checked again against the company registers.

- dotFive GmbH in Kaiserslautern does software and web development, and consulting for education: the same field.
- ZERODOTFIVE in Hamburg does security, cloud and AI consulting.
- Dotfive Limited in the UK is a software agency with a client in education.
- In the US, DOT5 was filed as a trademark for software in October 2026.
- dotfive.com is in use, and dotfive.de is for sale.

## Why dotsixteen

- [1rem is 16px in most browsers](https://www.w3schools.com/CSS/css_font_size.asp), so 16 is the usual text size on the web.
- [CSS began with 16 named colors](https://developer.mozilla.org/docs/Web/CSS/named-color). Orange, the color of the dot in the logo, was the next one added.
- Hex colors are written in base 16.
- No company, product or trademark with exactly this name turned up.

### What to know

- **dotsixteen.com is taken.** It is [for sale](https://forsale.godaddy.com/forsale/dotsixteen.com), with the price only on request. On the day of the check .de, .dev, .app and .net were free, and so were the names on npm, PyPI and GitHub.
- **Write the name out.** [Dot16 Studio](https://github.com/shoborun/dot16-studio) is a small pixel art editor for the browser, and "dot16" is also short for the wireless standard IEEE 802.16.
- **Similar trademarks exist.** [SIXTEEN MARCH](https://register.dpma.de/DPMAregister/marke/registerHABM?AKZ=019407139), an EU mark from November 2026, covers education and downloadable data. A lawyer should look at it first. [Sixteen](https://register.dpma.de/DPMAregister/marke/register/3020250043909/DE), a German mark from 2025, covers property, construction, travel and events.
- **It can be misheard** as "dotsixty". Say it to a few pupils and teachers, and let them type the address.

## The names compared

| Name | Trademarks (DE, EU, international) | .com | .de and .dev | npm and PyPI | Verdict |
|---|---|---|---|---|---|
| dotsixteen | No exact match, two similar | For sale | Free | Free | The name |
| dotsixtyfour | No exact match. [TEN SIXTY FOUR](https://register.dpma.de/DPMAregister/marke/registerIR?AKZ=1709515) is for mining | Free | Free | Free | Backup |
| dotthirtytwo | No exact match. [FOUR THIRTY TWO](https://register.dpma.de/DPMAregister/marke/registerhabm?AKZ=016602211) is for music events | Free | Free | Free | Third: the double t is easy to miss |
| dotfifteen | No exact match. Not searched for similar ones | Free | Free | Free | 15 means little in code |
| dotfortyeight | [FORTY EIGHT](https://register.dpma.de/DPMAregister/marke/register/3020242332697/DE) covers IT services in Germany | Free | Free | Free | Avoid |
| dotzeroone | [ONEDOTZERO](https://register.dpma.de/DPMAregister/marke/registerHABM?AKZ=007194798) covers education and software design | Taken | Free | Free | Weak |
| dotsixseven | Several "six seven" marks | Free | Free | Free | Avoid: a school meme |

None of these names had an account on GitHub. A name can still be reserved there.

dotsixtyfour has two flaws of its own: a US software company is called [Sixtyfour](https://www.ycombinator.com/companies/sixtyfour), and [64 is censored in China](https://globalvoices.org/2015/06/04/a-special-day-when-some-numbers-are-missing-in-the-chinese-internet/).

## The numbers in CSS

| Number | In CSS |
|---|---|
| 16 | 1rem, 16 first named colors, base of hex colors |
| 32 | 2rem |
| 48 | 3rem, and the [touch target Google recommends](https://web.dev/articles/accessible-tap-targets) |
| 64 | 4rem |
| 15 | Nothing found. [Safari on iPhones zooms into inputs](https://css-tricks.com/?p=339455) at 15px or less, but not at 16px |

The dot means something too:

```css
.dotsixteen { opacity: .16 } /* A class, and a number: both are valid. */
.16 { }                      /* Not valid: a class cannot start with a digit, unless it is escaped. */
```

## Other numbers ruled out

- **.1 to .9**, and with them .10 to .90: each is taken by a company or product. Mostly from the earlier research, and not all checked again.
- **.02, .11, .12, .21, .24, .42, .99:** in use by others.
- **.14, .18, .28, .88:** [codes of the far right](https://www.kas.de/de/web/extremismus/rechtsextremismus/rechtsextreme-codes) in Germany. 16 has no such meaning in that list, but 161 and 1161 are political codes, so keep them out of examples.

## Still to do

- [ ] Say the name aloud to a few pupils and teachers
- [ ] Trademark lawyer: similarity search in classes 9, 41 and 42
- [x] Register dotsixteen.de, where the app is
- [ ] Register dotsixteen.dev and .app, and the names on GitHub and npm. npm reserves a name only by publishing
- [ ] Choose a handle for Bluesky. With the domain, `dotsixteen.de` can be one, by a `_atproto` TXT record

Not checked: similar-sounding marks, the trademark registers of the US and the UK, and the German company register.
