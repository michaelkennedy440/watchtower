import pytest

from app.geo import resolve_us_state


@pytest.mark.parametrize("text,code", [
    ("Ohio", "OH"), ("OH", "OH"), ("N.Y.", "NY"), ("Mass.", "MA"), ("Tenn Area", "TN"), ("West Virginia", "WV"),
    ("W. Virginia", "WV"), ("D.C.", "DC"), ("Washington D C", "DC"), ("Washington", "WA"), ("Wash", "WA"),
    ("Alaska 6219N 14521W", "AK"), ("Ohio Turnpike", "OH"), ("Elmendorf Afb Alaska", "AK"),
])
def test_resolves(text, code):
    assert resolve_us_state(text) == code


@pytest.mark.parametrize("text", [
    None, "", "Area", "Washington And Oregon States", "Ky & Indiana", "Minnesota Topeka Kansas",
    "Mississippi Mass.", "Pacific Northwest", "Rocky Mountain Area",
])
def test_ambiguous_or_unknown_is_none(text):
    assert resolve_us_state(text) is None


def test_falls_back_to_second_text_only_when_first_fails():
    assert resolve_us_state(None, "Elmendorf Afb Alaska") == "AK"
    assert resolve_us_state("Ohio", "Texas") == "OH"


def test_ambiguous_first_text_does_not_fall_back():
    assert resolve_us_state("Ky & Indiana", "Tennessee") is None
