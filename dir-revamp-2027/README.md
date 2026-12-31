# DIR revamp 2027: prototypes

For review only. Not for UAT or the live site. Exported on 31 December 2026 from board 57 of the design canvas.

| Page | Folder | Will replace |
|---|---|---|
| DSS landing page | `dss-landing/` | `DSS.php` |

## Preview

The page loads its data and its navigation by script, so it needs a web server. Opening the file directly shows an empty page.

    cd dir-revamp-2027
    python3 -m http.server 8000

Then open http://localhost:8000/dss-landing/index.html

On Vercel, use the full address, with `/dss-landing/index.html` at the end. Without the last slash, the styles and pictures may not load.

## Updating the page

Edit in Excel and save as **CSV UTF-8**, or the Chinese text is damaged. Type dates as 2026-10-23. Nothing needs to be converted.

| Change | Edit | Also needed |
|---|---|---|
| Add a grant or non-grant application | One row in `data/project_info.csv`, `site_url` left blank | Nothing |
| Launch a project | Fill in the rest of its row, or add a row | Square thumbnail in `images/projects/` |
| Add news | One row in `data/news.csv` | Nothing |
| Change a highlight or its label | Its row in `data/highlights.csv` | Screenshot, 1040 x 650, in `images/highlights/` |

If something does not show, open the browser console. Mistakes in the CSV files are listed there, starting with "DIR data".

### project_info.csv

- A copy of the live file of 14 December 2026, merged with the grant list. The live file is unchanged. Keep both up to date until the new pages go up.
- 68 rows: 55 projects, 7 series pages, and 6 applications that have no website.
- A row with no `site_url` appears only on the grant pages.
- A row with a `project_group_color` is a series page, not a project.
- `series`, `short_title` and `summary` are new. If `short_title` is blank, the full title is used. If `summary` is blank, the description is cut short.
- The columns from `track` to `interview_url` come from the grant list.
- Changed from the live file: the English title in row 2 now says 1880-1990, and all dates are written as 2026-10-23.

### news.csv

The page shows the newest three rows by `date` whose `pages` include `dss`. `show_until` is optional. With no news, the panel is hidden.

### highlights.csv

Always seven rows, one for each place. The project that leaves takes the old place of the one that replaces it.

## Files

| File | What it does | Shared |
|---|---|---|
| `css/tokens.css` | Colours, text sizes and spaces, from the DIR 2027 Design System | yes |
| `css/site.css` | Links, buttons, cards and other shared styles, from the same place | yes |
| `css/nav-footer.css`, `js/nav.js`, `components/` | The v2 navigation and footer, until the new ones are designed | yes |
| `js/component-loader.js` | Loads the navigation and footer. Copied from the design system: do not edit | yes |
| `js/dir-data.js` | Reads the three CSV files | yes |
| `dss-landing/showcase.js` | The Project Showcase | no |
| `dss-landing/showcase-layout.js` | Where each project sits. Made by the layout script: do not edit by hand | no |
| `dss-landing/glide.js` | Slides the page into place at the showcase. Its settings are at the top of the file | no |
| `dss-landing/page.js` | Starts the page | no |
| `tools/showcase_layout.py` | Tidies the showcase after about five to ten new projects. Optional | |

## Do not rename

- Columns in the CSV files, and the seven places in `highlights.csv`.
- `data-header`, `data-footer`, `data-news`, `data-showcase`, `data-project-count`, `data-search-count`.
- The classes `showcase`, `showcase-top` and `showcase-back`.
- `--bar-height` in `css/nav-footer.css`: the height of the bar that stays at the top. The showcase and its scrolling use it. Set it again for the new navigation.
- The two CSS switches in `dss-landing.css`: up to 1000px the showcase uses its phone version, and up to 767px so does the rest of the page. The scripts follow the CSS.

## To do before the live site

- [ ] One shared PHP file that reads the CSV files for all pages, with the rules in `js/dir-data.js`.
- [ ] Let PHP write the news, the project count and a plain list of project links into the page, for search engines and for visitors without JavaScript.
- [ ] Live search counts. The numbers marked `data-search-count` are typed in. Agree what shows while they load, or if they fail.
- [ ] Check how the present `DSS_project.php` reads its CSV, before the new file replaces the live one.
- [ ] Confirm the two contact emails: libms@hkbu.edu.hk and yvonneso@hkbu.edu.hk.
- [ ] Remove `noindex` from the page. It is there to keep the sandbox copy out of search engines.
- [ ] Add the Google Analytics tag of the live site. It is left out here so that test visits are not counted.
- [ ] Links to other DIR pages go to the live site. Make them relative again.
- [ ] Change `?v=` in the page whenever a CSS or JS file changes. The CSV files do not need it.
- [ ] Test on real phones.
