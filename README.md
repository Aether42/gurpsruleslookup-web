# GURPS Rules Lookup

A free-to-access, web-based reference index for **GURPS Fourth Edition**. GURPS Rules Lookup helps players and Game Masters locate rules across published GURPS books and supplements without having to search each book individually.

**[Launch GURPS Rules Lookup](https://gurpsruleslookup.aetherchrome.com/)**

## About

GURPS has an extensive library of supplements, optional rules, and genre-specific material. Finding the relevant rule during character creation, campaign preparation, or play can be time-consuming, particularly when related material appears in several publications.

This project provides a searchable index of rules and their source references. It is intended to complement your existing GURPS library, not replace it.

**The tool identifies where rules are published; it does not reproduce or explain the rules themselves.**

## Features

- Search for rules by name or keyword, such as `Feint`, `Rapid Strike`, or `Fright Check`.
- Narrow searches by rule category or sourcebook.
- Include all indexed records, restrict results to the Dungeon Fantasy Roleplaying Game (DFRPG), or exclude DFRPG material.
- Locate relevant publications, page numbers, and reference codes.
- Access the lookup tool directly through a web browser.
- See the most looked-up rules in the page margin, for everyone or just you, over all time, the last 30 or 7 days, or today, optionally matching your search filters. Pin rules, jump back to recent ones, see which books you own, and get a rule and book of the day.

## Usage

1. Open [GURPS Rules Lookup](https://gurpsruleslookup.aetherchrome.com/).
2. Enter a rule name or keyword in the **Rule** field.
3. Optionally select a category, sourcebook, or DFRPG filter.
4. Select **Search** to retrieve matching references.
5. Click a result to open your local PDF at the indicated page. If you have not connected a matching PDF, the row opens the book's Warehouse 23 listing or searches the store for its title.

Use **Clear** to reset the search or **Show more** to display additional results when available.

Use **Connect my PDF folder** to match your own copies. A filename can be just the book title, such as `Psionic Powers.pdf`. A subtitle also works when it identifies a single book. GCS page-reference codes and Steve Jackson Games product codes are supported too. When a result has multiple matching PDFs, choose an edition from the **Ref** dropdown, then click **Open** or click the result. **Basic Set: Revised** is selected by default when available.

## Backing up and reconnecting PDFs

After matching your library, open **Manage books** and choose **Save my PDF settings**. Keep the JSON file somewhere private. It contains folder and file names, automatic matches, manual choices, removals and page offsets. It contains no PDFs and grants no access to your files.

If links disappear, try **Reconnect** first, or select the same folder in the same browser profile. The status shows separate counts for PDFs found and indexed books matched. If your choices are still missing, use **Manage books → Load my PDF settings**. Loading replaces your current settings, so save a copy first if you want to keep them.

GRL checks saved paths first, then tries a unique filename in the connected folder. Review these matches if you moved files or changed editions. Under **Only books with no PDF**, use **Browse** to resolve duplicates or reconnect files stored elsewhere. **Use automatic** clears a saved choice and retries the current filename match.

## Scope and Limitations

- The index covers GURPS Fourth Edition and indexed DFRPG material.
- Search results depend on the coverage and accuracy of the underlying community-maintained database.
- A missing entry does not necessarily mean that a rule does not exist.
- The tool is not a rules adjudication engine and does not determine whether optional rules apply to a particular campaign.
- No rulebook PDFs or verbatim rules text are provided.

## Credits and Acknowledgments

This web interface is hosted by **Aetherchrome** and builds upon the work of the GURPS community.

- **Tuvulu** — original rules lookup concept and maintenance of the community rules database.
- **Stefan Leng (stefanleng)** — development of the [GURPS Rules Lookup module for Foundry VTT](https://github.com/StefanLeng/GURPSRulesLookup).
- **Richard A. Wilkes (richardwilkes)** — [GURPS Character Sheet (GCS)](https://github.com/richardwilkes/gcs) and associated integration work, as credited on the website.
- **Steve Jackson Games** — publisher of GURPS and its sourcebooks and supplements.

## Support GURPS

This project is designed to help users find and use published GURPS material. If a search identifies a publication you do not already own, please support the game and its creators by purchasing a legitimate copy.

- [GURPS Official Website](https://www.sjgames.com/gurps/)
- [Warehouse 23 — Official Store](https://warehouse23.com/)
- [GURPS Character Sheet](https://gurpscharactersheet.com/)
- [GURPS Rules Lookup for Foundry VTT](https://foundryvtt.com/packages/GURPSRulesLookup)

## Legal and Trademark Notice

GURPS is a trademark of Steve Jackson Games. The GURPS rules and associated published material are copyrighted by Steve Jackson Games and their respective rights holders. All rights remain with their respective owners.

GURPS Rules Lookup is an unofficial, independent community resource. It is not affiliated with, sponsored by, or endorsed by Steve Jackson Games.

This website provides bibliographic references rather than copyrighted rules text. It does not grant any rights to redistribute GURPS publications or third-party project assets.

For information about the publisher's fan-content guidelines, see the [Steve Jackson Games Online Policy](https://www.sjgames.com/general/online_policy.html).

---

Hosted by **Aetherchrome** · [GURPS Rules Lookup](https://gurpsruleslookup.aetherchrome.com/)
