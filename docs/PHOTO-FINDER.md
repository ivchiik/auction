# Find a better picture

A search starts with a card. For example, choose **Tacos al Pastor** in [Photo finder](http://127.0.0.1:4326/#card=food--tacos-al-pastor). The existing picture shows the meat during preparation. A better match shows the plated dish at the size players see.

## Using the private desk

1. Search by name or choose a category. Read the subtitle and why the current picture is hidden. A matching model name may still have the wrong year.
2. Choose **Find photos** to search public sources for an eligible card. No upload or search phrase is required. The search sends public subject terms to the providers. The model compares the pictures locally. Links to external sites open separately.
3. Inspect up to three different candidates. Look at the small preview as well as the full frame. Check who is pictured in a group, whether the version matches and who supplied the file.
4. Select **Choose as replacement** only when the subject is clear. A weak match requires a reason. **Undo last choice** restores your previous decision. The [accuracy desk](PHOTO-ACCURACY.md) still protects the current picture. [Developer reuse](PHOTO-RIGHTS.md) is a separate decision.

Start in **With options** to review existing results or **Shortlisted** to see strong suggestions first. Searching by name includes visible cards too. The live review queue can differ from a phone build made before the latest decisions. This desk never changes the phone's photos.

**An example with people.** An athlete photographed with two fans may appear prominently enough in the original but become hard to identify in the small preview. A name on a shirt can help. Check the event date before implying the photo comes from the player's active career.

**Characters and films.** The private desk uses references and owner-supplied pictures for these categories. A reference page can tell us which person or edition the card describes. An image file supplies the pixels to compare. A picture with two characters can work if the intended subject is clear in the preview. A stand-in such as a landscape stays hidden.

## Understanding the shortlist

A rank compares candidates. A score of 80 does not imply an 80% chance of being right. Repeated copies of one photograph provide little new information. Several distinct views with consistent captions provide more evidence. Group shots, unclear model years, backgrounds and conflicting identities need care. A strong suggestion never confirms an image or publishes it automatically.

| What the desk shows | What to do |
| --- | --- |
| Strong match | Inspect the suggested photo and the card preview. The desk automatically shortlists strong options. One clear photo can qualify when visual and written evidence agree. |
| Possible match | Compare the options. Read the warnings about similar subjects, groups and versions. |
| Weak match | Leave the photo hidden if you cannot confirm it. You can try another search later. |

The matcher compares a whole picture and a small crop against the card description, similar cards and common mistakes. It checks for repeated files, similar images and repeated credits. Different websites can still share one original. A group picture can help support a lead, but the matcher cannot point out which person in a group is the intended subject.

For a car with a model year, a strong suggestion requires evidence for that exact year. An adjacent year in the title is a conflict, even when the description mentions the target year. An unclear model year stays below strong. Check the title yourself for qualifiers such as “circa” and for dates far from the name. The matcher can miss them.

If the model cannot load, a note explains that visual checking is unavailable. The desk can still order leads by captions, image quality and provenance. No result can earn a strong match in that mode. If a search provider is busy, earlier usable candidates remain available.

## What Find photos searches

For a song, the desk looks for the credited artist. For a car, it combines make, model and year. The subject of a Formula One team card is the team car. The provider receives only public search terms. Photo comparisons and your review history stay on the Mac.

1. The finder searches Wikimedia Commons and Openverse. A search can broaden the wording when the first query returns too few leads.
2. With fewer than three new leads and enough time left, the finder can check the files on a same-name English Wikipedia article. It uses the [MediaWiki images](https://www.mediawiki.org/wiki/API:Images) and [image information](https://www.mediawiki.org/wiki/API:Imageinfo) interfaces. A rate limit from Wikimedia stops that fallback.
3. This extra route only contributes images hosted by Commons. A photo found on a page still has to match on its own merits. The page title never becomes the photo caption. A Commons image seen through multiple sites counts once.

For a concrete example, open [Red panda](http://127.0.0.1:4326/#card=animals--red-panda). Compare the full picture to the small crop. A single animal looking toward the camera may read better than a group in the branches even when the scores tie.

The matcher uses the [local CLIP model](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523) to compare pictures with words. The [model card](https://huggingface.co/openai/clip-vit-base-patch32#limitations-and-bias) describes limitations in distinguishing similar subjects. Check a fresh set of known matches and deliberate mismatches before changing thresholds.

## Starting on the review Mac

Run from the repository root with Node 22.14 or later, the [private photo collection](PHOTOS.md#maintaining-the-library) and the model setup below. Keep this terminal running.

```sh
node backend/rights/finder.mjs
```

Open [Photo finder](http://127.0.0.1:4326/). It runs independently of the rating database. The optional [photo accuracy and rights pages](http://127.0.0.1:4325/accuracy) run from `node backend/rights/server.mjs` in a second terminal.

## Keeping the research local

Search results, pictures and decisions live under `.work/open-media/finder/`. This folder stays out of Git. Keep it with your private media backup. The public service cannot serve these proposals.

| Private input | How the desk uses it |
| --- | --- |
| `references.json` | Optional object keyed by card ID. Each value holds an HTTPS `url` and a short `note`. A reference only opens when you follow its link. |
| `seeds.json` | Optional list of prepared leads. Each entry holds `cardId`, `title`, `source`, `credit`, `license`, `origin` and a relative `path` under `seeds/`. Keep unknown credits and terms empty. |
| `inbox/<category>/` | Optional unlabelled owner pictures. A comparison can consider up to 50 new pictures for a card. Separate folders keep unrelated categories apart. |

If you already have prepared leads, compare them once with the server stopped. Omit this step on a fresh desk. The command works offline, skips completed comparisons when the card and lead list match, and leaves proposals alone.

```sh
node backend/rights/finder.mjs --seed
```

To repeat a single comparison after updating the matcher, use `node backend/rights/finder.mjs --seed --force --card food--tacos-al-pastor`. Earlier results remain available. New web searches run one card at a time from the desk.

## First setup on another Mac

The review Mac already has the model. For a fresh setup the commands below use a private Python environment and the pinned model files. The weights and tokenizer together require about 156 MB before the Python packages. Keep them out of Git. These dependencies belong to the private catalog workflow only.

```sh
umask 077
mkdir -p .work/match21/model
python3.13 -m venv .work/match21/venv
.work/match21/venv/bin/python -m pip install --only-binary=:all: -r backend/rights/photo-match-requirements.txt
```

Download the four files from the same revision. Check the digests before opening the model.

```sh
(
  set -e
  cd .work/match21/model
  base=https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523
  for file in tokenizer.json preprocessor_config.json onnx/vision_model_quantized.onnx onnx/text_model_quantized.onnx
  do
    curl --fail --show-error --location --proto '=https' "$base/$file" --output "${file##*/}"
  done
  shasum -a 256 -c - <<'DIGESTS'
6f638fb9401a6d6296feff533ee7efe657b787c49f954f82f5906b36ef2a1b1f  preprocessor_config.json
73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a  text_model_quantized.onnx
f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd  tokenizer.json
583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299  vision_model_quantized.onnx
DIGESTS
)
```
