# Sharing Auction images with other developers

Use [Photo rights](http://127.0.0.1:4325/) on the Mac that holds the private collection. The December 21 import contains 3,114 pictures. Every picture starts unreviewed. Checking a source or creating a credit never approves a file.

## Review one picture

1. Open Photo rights from Catalog Studio. If the page is unavailable, start `node backend/rights/server.mjs` from the project root. This uses the private [photo library](PHOTOS.md) on disk and listens on this computer only.
2. Open [Miso Soup](http://127.0.0.1:4325/#photo=p98ee27bffc4dc20cb7) or search for its name. Compare the picture with its card, the source page, the original credit and the applicable license. Review the checks, file details and attribution. Check the date of the source evidence.
3. Record the reason for a decision. Use **Hold** while researching. Use **Reject** and mark the photo for replacement if it needs a different image. Choose **With candidates** under **Replacement candidates** or open [a basketball example](http://127.0.0.1:4325/#photo=pd50bea22a266b192a6). Check the actual image, subject, date, team, license and restrictions on the candidate's Commons page. Saving a candidate keeps the current picture in place.
4. To request permission, copy the draft, check the recipient and use the [terms below](#start-with-the-right-question) to make the request precise. Include independent developers, the public API and commercial downloads. Sending an email is a separate manual step. Keep any reply in private storage.
5. Use **Approve** only if the exact file and the proposed uses have adequate support. Give an evidence reference and a reason, check each condition and record an expiry date if one applies. Keep personal details and private correspondence out of the text. Review the history before changing a previous decision.

### What the automated check found

The December 21 check compared the original and source addresses, author credit, license name and license link against [Commons image metadata](https://www.mediawiki.org/wiki/API:Imageinfo). Of 1,677 source pages, 1,667 matched these fields. Ten lacked a usable source credit. Separately, 185 pages flagged restrictions. These counts can overlap. A field match alone says nothing about the underlying artwork or the right to use someone's likeness.

The search suggested one possible replacement for each of 941 third-party images. These comprise 322 NBA, 316 soccer, 283 NFL and 20 Formula 1 pictures. The suggestions use article names, occupations, image format, credits and license labels as filters. Check the actual image before making a choice. The other 448 third-party images have no suggestion in this run. Searches for replacements exclude fictional characters and film posters.

The private `artifacts/builds/Auction-photo-audit.csv` captures this first audit. Its `reviewUrl` opens the current record in the desk, while `privateImageUrl` opens the local file. The remaining columns include source links, checks, candidate details, attribution and the hash. The CSV records the import state. Later changes appear in the desk's history.

### What a decision changes

The [developer preview](http://127.0.0.1:4325/api/v1/photos) lists only approved current versions. Match an entry's `id` to `photo.id` in [Open Data](../backend/OPEN-DATA.md). If there is no match, leave the developer image URL empty. Use only the returned `imageUrl`, keep the attribution and follow the source license. Each image request checks the file's size and SHA-256. The app's local image route and the private gallery include unreviewed images. Never expose these services to the internet.

The desk stores the history under `.work/open-media/rights/`. A change to the recorded file, source, credit, license or proof requires a fresh review. An expired decision stops qualifying after its last valid UTC date. The worksheet, the older Open Data review column and this decision history are separate. Only the desk controls the developer photo preview. Back up the history with the matching evidence, review file and objects before moving machines.

## Start with the right question

Can Auction host this exact file for download, and can a developer legally put it in their own app? A license allowing in-game display alone leaves the second question open. Keep the photo terms separate from the licenses for Auction's code and catalog data.

For a spreadsheet review, open `rights-review.csv` from the private snapshot. Filter by `reviewGroup`, open `reviewUrl` to see the local image and follow `source` to the original record. A URL that goes straight to a JPEG or PNG does not explain who controls the rights. For those rows find the original file page or contact the rights holder. Check the exact file and license version. A label from the catalog is only a starting point.

| Review group | Files | What to check |
| --- | ---: | --- |
| CC0 | 111 | Verify that the original rights holder applied [CC0](https://creativecommons.org/publicdomain/zero/1.0/) to this work. Preserve the source for traceability. |
| Public domain | 245 | Check the reason the work is public domain and the countries in which that applies. Keep the supporting source. |
| CC BY | 395 | Verify the linked version. Carry the required attribution, source, license and other notices with the image. Identify modifications. See [BY 4.0](https://creativecommons.org/licenses/by/4.0/) for a 4.0 example. |
| CC BY-SA | 921 | Check the same credits and notices. If you share an adaptation, follow that license's ShareAlike terms. See [BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). |
| Other licenses | 5 | Read the exact government terms or obtain the specific license where the label just says Attribution. |
| Auction illustrations | 48 | Check creation records, account terms, inputs and who can grant rights to others. Decide what use to permit. |
| Third-party source | 1,389 | Confirm a suitable license or obtain express permission for developer downloads and reuse. Otherwise withhold the file and offer a replacement when ready. |

A file can have additional limits involving privacy, a person's likeness, trademarks or a pictured work. Check these separately, especially for recognizable people and artwork. See the [Commons reuse guide](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia). You still need evidence of permission even when the download works.

## Two source checks

- [Miso Soup 001.jpg](https://commons.wikimedia.org/wiki/File:Miso_Soup_001.jpg) lists Ocdp and CC0 1.0. The [local review copy](http://127.0.0.1:4323/#photo=p98ee27bffc4dc20cb7) is a 330-pixel Wikimedia thumbnail. This is a good first review candidate.
- A sample credit for [Apple pie 14.jpg](https://commons.wikimedia.org/wiki/File:Apple_pie_14.jpg) is “Apple pie 14.jpg” by Shisma, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), via Wikimedia Commons. [Auction's copy](http://127.0.0.1:4323/#photo=p218a442b73fc38bcd2) uses the 330-pixel Wikimedia thumbnail. Add any changes you make, such as cropping, to the credit.

These checks confirmed only the author and license labels on those two source pages. For works under Creative Commons, retain the actual license. In particular, under [BY-SA 4.0 section 2](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en), recipients get a license offer directly from the licensor. Don't replace it with Auction's software license.

## Asking for permission

Where terms are unclear, identify the copyright holder or someone authorized to license the work. If one party represents multiple images, attach an exact list and ask them to identify which files they control. A delivery host may have no authority to grant rights. For general guidance see [How to Obtain Permission](https://www.copyright.gov/circs/circ16a.pdf).

A draft message follows. Fill in the brackets and agree on actual written terms before releasing any files.

> Hello [name],
>
> I'm developing Auction and a public API for other developers. Do you control the rights to the images identified in [list of titles, source links, file identifiers and sizes]?
>
> Could you offer them under CC BY 4.0, or provide a written, worldwide, non-exclusive license for Auction to store, resize, crop, display and distribute the image files through its app, public API and downloadable archives? I would also like developers who receive these files to be able to download, cache, adapt and redistribute them in their own free and commercial products. Please specify whether developers are licensed directly or Auction can grant these rights to them.
>
> Please confirm which files are covered, the duration, any fees or royalties and payment terms, required credits, limits on modifications or distribution, and any separate permissions we would need. I would prefer a royalty-free grant. Please send the written license and the attribution wording you require.
>
> Thank you,\
> [name and contact]

For a negotiated agreement governed by Georgian law, read [Articles 40 and 42](https://www.matsne.gov.ge/en/document/view/16198). Specify the works, uses, term, territory, payment terms and authority for downstream use in writing. Ask a lawyer to check unclear terms before public distribution.

## Keep a record and enforce it

1. Save the source evidence or signed grant privately. Record its reference in `evidenceRef`. Record who checked it and when. Keep private correspondence out of the public API.
2. Record the permitted uses for Auction, public API downloads, third-party reuse, adaptations and commercial use separately. Record the territory, expiry, credit and any restrictions. Leave an unresolved file on hold. A spreadsheet entry alone cannot grant rights.
3. Only enable public download when the intended use is covered. For the planned public API, omit the image URL when rights are unclear and return only metadata that is independently permitted. Avoid substituting an unreviewed third-party image URL.
4. Tie a decision to the SHA-256 digest, source, terms and credit. Recheck a replacement or terms change. Keep creator, source page, license name and URL, modification notes and required notices with each approved download. Include a credit list with any bulk export.
5. Use controlled storage for approved files. The private preview and ZIP include unreviewed files and must stay private. The worksheet is a local record only. It does not publish a file or modify the running API.
