"""Map known text to the phoneme durations reported by the speech model."""
from difflib import SequenceMatcher
import re
import unicodedata


def letters(phonemes):
    return [char for char in phonemes if char.isalnum() or unicodedata.category(char).startswith("M")]


def word_times(text, phonemes, phonemize):
    words = re.findall(r"\S+", text)
    expected, owners = [], []
    for index, word in enumerate(words):
        phones = letters(phonemize(word))
        expected.extend(phones)
        owners.extend([index] * len(phones))
    actual, spans = [], []
    for phone, start, end in phonemes:
        chars = letters(phone)
        actual.extend(chars)
        spans.extend([(start, end)] * len(chars))
    matches = [[] for _ in words]
    for block in SequenceMatcher(None, expected, actual, autojunk=False).get_matching_blocks():
        for offset in range(block.size):
            matches[owners[block.a + offset]].append(spans[block.b + offset])
    result = []
    previous = 0
    for index, word in enumerate(words):
        found = matches[index]
        if found:
            start = max(previous, min(span[0] for span in found))
            end = max(start, max(span[1] for span in found))
        else:
            start = previous
            following = next((min(span[0] for span in group) for group in matches[index + 1:] if group), previous)
            end = max(start, following)
        result.append({"word": word, "start": round(start, 4), "end": round(end, 4)})
        previous = end
    # Coarticulated articles can share a phoneme with the preceding word.
    for index, item in enumerate(result):
        if item["end"] > item["start"]:
            continue
        before = result[index - 1] if index else None
        after = result[index + 1] if index + 1 < len(result) else None
        if before and before["end"] - before["start"] > .08:
            item["start"] = round(item["end"] - .04, 4)
            before["end"] = item["start"]
        elif after and after["end"] - after["start"] > .08:
            item["end"] = round(item["start"] + .04, 4)
            after["start"] = item["end"]
    return result
