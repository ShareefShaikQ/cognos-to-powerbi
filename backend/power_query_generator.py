"""
power_query_generator.py
Generates Power Query (M) transformation logic for Cognos-sourced columns
that don't exist as physical columns in the migrated CSV/blob source --
most commonly date-part attributes Cognos exposed as a column (Year_,
Month_, ...) but that the raw export only has as a single date column
(assumed "OrderDate" unless overridden).

WHY THIS IS ITS OWN MODULE (split out of tmdl_generator.py): TMDL
generation and data transformation are two different responsibilities.
tmdl_generator.py's job is to emit valid TMDL for a semantic model; it
shouldn't also be the place that knows how to compute a quarter number
from a date. As more Cognos reports get migrated, the list of derived
attributes this needs to cover will grow -- Quarter_, Week_,
FiscalYear_, MonthName_, DayName_, and whatever the next report throws
at us. That growth belongs in one rule table here, not as accumulating
special-case branches inside the TMDL generator.

CURRENT SCOPE: single-date-column date-part derivations. Each entry in
DATE_DERIVATION_RULES maps a known Cognos-style derived source_column
name to the M expression and M/TMDL type used to compute it from a raw
date column.

WHAT THIS DELIBERATELY DOES NOT DO: silently handle every column ending
in "_". Trailing underscore is used here only as a *heuristic to flag
candidates* (looks_derived()) -- a name matching that pattern but absent
from DATE_DERIVATION_RULES is reported back to the caller as
`unsupported` rather than silently treated as a normal placeholder
column or, worse, silently guessed at. Migrating a new report that
introduces "FiscalYear_" should surface a warning and a one-line rule
addition here, not a column that quietly does the wrong thing (or
nothing) in the generated model.
"""
import re


# name -> (m_expression_fn(date_col: str) -> str, m_type)
# m_expression_fn takes the raw date column name and returns the M
# expression (without the "each " prefix) that computes this attribute.
# Every expression wraps the source column in Date.From(...) so this
# still works whether the source column comes through as text, date, or
# datetime -- see the ChangeTypes/type-hint discussion in
# tmdl_generator.py for why that matters in practice.
DATE_DERIVATION_RULES = {
    "Year_": (
        lambda col: f"Date.Year(Date.From([{col}]))",
        "Int64.Type",
    ),
    "Month_": (
        lambda col: f"Date.Month(Date.From([{col}]))",
        "Int64.Type",
    ),
    "Quarter_": (
        lambda col: f"Date.QuarterOfYear(Date.From([{col}]))",
        "Int64.Type",
    ),
    "Week_": (
        lambda col: f"Date.WeekOfYear(Date.From([{col}]))",
        "Int64.Type",
    ),
    "MonthName_": (
        lambda col: f"Date.MonthName(Date.From([{col}]))",
        "type text",
    ),
    "DayName_": (
        lambda col: f"Date.DayOfWeekName(Date.From([{col}]))",
        "type text",
    ),
}

# Every name this module knows how to derive -- tmdl_generator.py uses
# this to exclude these from Table.TransformColumnTypes (ChangeTypes),
# since they don't exist in the raw CSV at that point in the M query;
# they're typed directly via their own Table.AddColumn call instead.
DERIVED_COLUMN_NAMES = set(DATE_DERIVATION_RULES.keys())

DEFAULT_DATE_SOURCE_COLUMN = "OrderDate"

_TRAILING_UNDERSCORE = re.compile(r"_$")


def looks_derived(name: str) -> bool:
    """Heuristic only: Cognos-derived date attributes in reports seen so
    far end in an underscore (Year_, Month_, Quarter_...). Matching this
    pattern does NOT mean this module knows how to generate the column
    -- it only means it's worth flagging as a candidate if it's not
    already in DATE_DERIVATION_RULES. A real physical column that
    happens to end in "_" for some other reason will also match; callers
    should treat `unsupported` as "needs a human to confirm", not as
    "definitely broken"."""
    return bool(_TRAILING_UNDERSCORE.search(name or ""))


def build_derived_columns(column_names, previous_step: str, date_source_column: str = DEFAULT_DATE_SOURCE_COLUMN):
    """
    Generate M steps for any known derived date attributes present in
    column_names, chaining each new step off the previous one.

    Parameters
    ----------
    column_names : list[str]
        Every source_column name the table declares (physical or
        derived) -- used to decide which derivations to emit, in the
        order they appear.
    previous_step : str
        Name of the M step to chain the first derived column off of.
        Never hardcoded by this function -- callers pass in whatever
        step actually ran last, since that may vary per table.
    date_source_column : str
        The raw date column to derive from. Defaults to "OrderDate";
        override per table if a report uses a different date column.

    Returns
    -------
    (steps, final_step, unsupported) : (list[str], str, list[str])
        steps -- M step strings to append, in a stable, deterministic
            order (the order columns appear in column_names).
        final_step -- name of the last step written, or `previous_step`
            unchanged if nothing was added.
        unsupported -- names that look derived (trailing "_") but have
            no rule in DATE_DERIVATION_RULES. Callers should surface
            these as a warning rather than silently doing nothing with
            them.
    """
    steps = []
    current = previous_step
    unsupported = []

    for name in column_names:
        if name in DATE_DERIVATION_RULES:
            expr_fn, m_type = DATE_DERIVATION_RULES[name]
            step_name = f"Add{name.rstrip('_')}"
            steps.append(
                f"\t\t\t    {step_name} =\n"
                "\t\t\t        Table.AddColumn(\n"
                f"\t\t\t            {current},\n"
                f'\t\t\t            "{name}",\n'
                f"\t\t\t            each {expr_fn(date_source_column)},\n"
                f"\t\t\t            {m_type}\n"
                "\t\t\t        )"
            )
            current = step_name
        elif looks_derived(name) and name not in unsupported:
            unsupported.append(name)

    return steps, current, unsupported