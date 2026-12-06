# Repository Guidelines

## Project Structure

`data/service-usage.json` is the repository's source dataset for the service health dashboard. It contains daily service metrics by region, including request counts, error counts, p95 latency in milliseconds, and cost in USD. The current checkout contains the dataset only. Dashboard source, UI assets, and automated tests have yet to be added.

## Local Validation

Run these commands from the repository root. The dataset needs no build or local server.

- `python3 -m json.tool data/service-usage.json >/dev/null` checks that the dataset parses as JSON. Review field values separately because this command checks syntax only.
- `git diff --check` checks tracked changes for whitespace errors.
- `git diff -- data/service-usage.json` shows the affected rows for review.

## Data Format and Naming

Match the existing JSON layout with two-space indentation and one compact object per line. Preserve the existing snake_case field names, such as `p95_ms` and `cost_usd`. Use `YYYY-MM-DD` dates and retain the existing service and region identifiers. Keep counts and costs as JSON numbers, and preserve `null` for missing latency measurements. Keep edits focused so reviewers can identify the rows that changed.

## Testing Guidelines

There is no configured test framework or coverage threshold. For data changes, run the JSON syntax check and review the affected rows for expected fields and types. Check that error counts do not exceed request counts. The dataset already contains a repeated date, service, and region combination, so account for repeated combinations and missing latency when adding aggregation logic.

## Commits and Pull Requests

The only existing commit uses a short, plain-language subject (`Added raw data inside data directory`). Use a similarly concise subject that describes the change. In pull requests, summarize the change, note which services or dates a data update affects, and report the validation you ran. Link the related issue when applicable.
