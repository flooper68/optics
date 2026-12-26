---
name: pr-pictures
description: Attaches before and after pictures or recordings to a pull request through GitHub in Chrome, and says what to write when Chrome is not available. Use when a pull request changes something visible.
---

GitHub stores the files itself. `gh` cannot attach files, so this needs the Claude in Chrome extension, with the owner signed in to GitHub. What to capture is in Brain, project `optics`, `processes/pull-requests.md`.

Use invented or seed data only, and look at every picture before you upload it: no real people, customers, addresses, machine names or tokens. An uploaded file is public at once, even when no text links to it.

## With Chrome

1. Open the pull request in a new tab.
2. Find the file input of the comment box at the bottom (`#fc-new_comment_field`) and give it the files with the `file_upload` tool of the extension, under 10 MB in one call. Do not click "Attach files": it opens a window of the system that you cannot use.
3. Wait until the text box shows one address per file, `https://github.com/user-attachments/assets/…`, and no "Uploading". Copy the addresses. **Do not send the comment.** Empty the box and close the tab.
4. Put the addresses into the description with `gh pr edit <number> --body-file <file>`: pictures in the table, a recording as its address alone on a line.
5. Open the pull request again and check that each picture loads.

```markdown
| State | Before         | After         |
| ----- | -------------- | ------------- |
| Light | ![before](url) | ![after](url) |
```

## Without Chrome

The extension is not connected, GitHub is not signed in there, or the upload fails twice: **do not upload the pictures anywhere else**, neither to a branch nor to another service, and do not wait. Write this under Evidence and go on:

> **Pictures not uploaded:** <the reason>. Looked at: <screens, states, sizes, light and dark>. <What was seen, before and after.>

Tell the owner in your answer too. Missing pictures do not hold back the pull request, its review or the merge. Looking at the change yourself is still required.
