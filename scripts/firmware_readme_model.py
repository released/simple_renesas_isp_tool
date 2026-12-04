"""Read-only Markdown units and literal binding for reviewed README translation."""
import re

LITERALS = re.compile(
    r"`[^`\n]+`|https?://[^\s)]+|"
    r"(?:RL78_|Sample_Project_RH850_)[A-Za-z0-9_]+|"
    r"\bR[57][A-Za-z0-9]+\b|\bP[0-9]+(?:[._][0-9]+)?\b|"
    r"0x[A-Za-z0-9]+\b|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:\.[0-9]+)*"
)


def normalize(text):
    values = []
    def replace(match):
        token = "{" + str(len(values)) + "}"
        values.append(match[0])
        return token
    key = LITERALS.sub(replace, re.sub(r"\s+", " ", text.strip()))
    return key, values


def restore(template, values):
    wanted = [int(value) for value in re.findall(r"\{(\d+)\}", template)]
    if set(wanted) != set(range(len(values))):
        raise ValueError("Translation omitted or invented a literal placeholder")
    return re.sub(r"\{(\d+)\}", lambda match: values[int(match[1])], template)


def units(text):
    """Preserve complete fenced examples; normalize only prose line wrapping."""
    lines = text.replace("\r\n", "\n").splitlines()
    output = []
    at = 0
    while at < len(lines):
        if not lines[at].strip():
            at += 1
            continue
        first = lines[at]
        fence = re.match(r"^\s*(`{3,}|~{3,})", first)
        if fence:
            begin = at
            at += 1
            while at < len(lines) and not re.match(r"^\s*" + re.escape(fence[1][0]) + "{" + str(len(fence[1])) + r",}\s*$", lines[at]):
                at += 1
            if at >= len(lines):
                raise ValueError("Unclosed fenced example")
            output.append(("literal", "\n".join(lines[begin:at + 1])))
            at += 1
            continue
        begin = at
        at += 1
        while at < len(lines) and lines[at].strip() and not re.match(r"^\s*(`{3,}|~{3,})", lines[at]):
            at += 1
        block = "\n".join(lines[begin:at])
        if block.startswith("|"):
            output.append(("table", block))
        elif re.match(r"^#{1,6} ", block):
            output.append(("heading", block))
        elif re.fullmatch(r"`[^`]+`", block.strip()):
            output.append(("literal", block))
        else:
            output.append(("prose", block))
    return output
