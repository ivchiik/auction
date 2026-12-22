# Follow one rating from Studio to Open Data

**Can a developer read a new score without seeing the editor's private note?** Yes. In this exercise, a single save changed Pkhali's Studio score from **88 to 89**. All seven lists showed 89. The API returned that value alongside the original 88 and the game score of 90. The edit reason stayed in the editor's database.

You can read the completed example below, or repeat it in about ten minutes. The two screenshots come from the same isolated database. The exercise never publishes data or changes an installed game.

| Step | Which service is running? | What happens to the same lesson folder?                |
| ---- | ------------------------- | ------------------------------------------------------ |
| 1    | Studio on 4326            | Creates the catalog and accepts an edit                |
| 2    | Neither lesson service    | Studio closes the database and releases its lock       |
| 3    | Open Data on 4327         | Loads a fixed snapshot and answers read-only requests  |
| 4    | Studio on 4326 again      | Shows the saved history and lets you restore the score |

The normal services on 4317, 4318 and 4320 can stay open. Use the two lesson ports only after their startup messages match the folder you created. Practice Studio keeps edits in memory, so it cannot carry this edit across a restart.

## 1. Make one private edit

Use the [installation steps](README.md#start-the-servers) if this is a new checkout. Open Terminal in the Auction project folder. Keep this terminal open for the whole exercise.

```sh
mkdir -p .work
lesson_db=$(mktemp -d .work/lesson.XXXXXXXX)
printf 'My lesson folder is %s\n' "$lesson_db"
```

`mktemp` creates a fresh folder. The shell remembers its path in `lesson_db`. You should see `.work/lesson.` followed by eight characters. Copy the printed name somewhere convenient. Run this next command in the same terminal.

```sh
AUCTION_PORT=4326 AUCTION_DB="${lesson_db:?Create the lesson folder first}" npm --prefix backend start
```

Check that the startup message shows **4326** and the exact folder printed above. The expression inside the braces stops the command if the variable is empty. This keeps a missing lesson path from silently opening the default database.

1. Open [Pkhali in the lesson editor](http://127.0.0.1:4326/library?group=food&q=pkhali&card=food--pkhali). **Local database** is expected here because this lesson must survive a restart.
2. Open [the card JSON](http://127.0.0.1:4326/api/cards/food--pkhali) in another tab. Confirm `rating` is 88, `profile.rating` is 90, `revision` is 0 and `history` is empty.
3. In Studio, set **New rating** to **89** and **Reason for change** to **Testing the snapshot**. Select **Save rating** once.
4. Refresh the JSON tab. Check that `revision` is 1 and `history[0].reason` contains your note. Compare [Full Course](http://127.0.0.1:4326/api/cards?group=food&pack=food-full-course&q=pkhali) and [Georgian Table](http://127.0.0.1:4326/api/cards?group=food&pack=food-georgian-table&q=pkhali). Both show 89 for the same ID.

![Studio shows Pkhali after the save. Imported is 88, New games is 90 and Studio is 89.](../artifacts/screenshots/lesson-pkhali-studio.png)

**What did the browser send?** In the Network tab, look for `PATCH /api/cards/food--pkhali/rating`. The request uses the revision you read before the save.

```json
{ "rating": 89, "reason": "Testing the snapshot", "revision": 0 }
```

In [library.ts](library.ts), `saveCardRating` updates the row and adds one history entry in the same transaction. A second request using revision 0 now receives HTTP 409. It cannot overwrite revision 1.

## 2. Hand the database to the reader

Press **Control+C** in the lesson terminal. Wait for the shell prompt to come back. The lesson editor links will now stop responding. The folder still contains the saved data.

**Predict the result.** Will the [regular API on 4320](http://127.0.0.1:4320/api/v1/records/food--pkhali) automatically show 89?

<details>
<summary>Check your prediction</summary>

No. The regular API uses its own database by default. In the completed example its Studio score stayed 88. The next command points a new reader at the exact folder you edited.

</details>

## 3. Check the developer response

Run this in the same terminal. Keep the value of `lesson_db` unchanged.

```sh
AUCTION_PORT=4327 AUCTION_DB="${lesson_db:?Create the lesson folder first}" npm --prefix backend run open-data
```

Wait for the explorer address and confirm the same folder appears in the startup message. This launch prepares the index and verifies [private media storage](OPEN-DATA.md#where-the-pictures-live). The HTTP interface accepts reads only.

1. Open [the lesson explorer](http://127.0.0.1:4327/#category=food&q=pkhali&record=food--pkhali). The selected record should be Pkhali.
2. Choose **Open record JSON** or [open the response directly](http://127.0.0.1:4327/api/v1/records/food--pkhali). Find `item.rating`. Compare the labels, since Studio and the explorer use different column orders.
3. [Download the single matching record](http://127.0.0.1:4327/api/v1/food?q=pkhali&format=json). Search for `Testing the snapshot`. The private reason, revision and history are absent. Photo metadata includes credit and review status. The export contains no image file.

| Question                            | Studio field     | Open Data field         | Result |
| ----------------------------------- | ---------------- | ----------------------- | -----: |
| What score did the card start with? | `originalRating` | `item.rating.original`  |     88 |
| What did the editor save?           | `rating`         | `item.rating.studio`    |     89 |
| What do fresh games use?            | `profile.rating` | `item.rating.editorial` |     90 |

![The read-only explorer shows the same dish with Imported 88, Studio 89 and Editorial 90.](../artifacts/screenshots/lesson-pkhali-open-data.png)

The `snapshot` field identifies the complete catalog used for this response. In the completed run, the regular API and the lesson API had different snapshot IDs. Comparing both full JSON exports showed one changed score across 3,171 records.

## 4. Prove the history survived

Press **Control+C** to stop the lesson reader. Wait for the prompt, then reopen the same folder in Studio.

```sh
AUCTION_PORT=4326 AUCTION_DB="${lesson_db:?Create the lesson folder first}" npm --prefix backend start
```

1. Reopen [the lesson card](http://127.0.0.1:4326/api/cards/food--pkhali). The score should still be 89 and the history should contain your note. The API left the note out of its response. The database kept it.
2. In [Studio](http://127.0.0.1:4326/library?group=food&q=pkhali&card=food--pkhali), restore **88** with the reason **Restoring the lesson score**.
3. Refresh the card JSON. The revision is 2. The first entry shows 89 to 88 and the older entry shows 88 to 89.
4. Stop the lesson server with **Control+C**. The isolated folder stays under `.work`, outside Git. To repeat the exercise from zero, start at Step 1 with a new folder.

### If you get stuck

| Symptom                                          | What to check                                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| The shell says to create the lesson folder first | Use the original terminal. If it closed, set `lesson_db` to your saved relative folder name and confirm it exists before restarting. |
| Another process is using the database            | Stop the previous lesson service and wait for its terminal prompt. Leave the lock file in place.                                     |
| A link refuses to connect                        | 4326 works during the editing steps and 4327 during the reading step. 4320 is optional for comparison.                               |
| The snapshot still shows 88                      | Check the port, database folder and the field name. The imported score always stays 88 in this example.                              |

Return to the [backend guide](README.md#check-your-work) or try the [developer client](OPEN-DATA.md#use-the-javascript-client).
