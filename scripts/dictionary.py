"""Build the bundled subset from ECDICT. See docs/dictionary.md."""
import csv
import gzip
from pathlib import Path
import re
import sys

# Short supplemental senses for course material. Keep the original definitions too.
extra = {
    "hello": "你好", "stack": "栈", "queue": "队列", "push": "压栈", "pop": "出栈",
    "widget": "组件，控件", "flutter": "跨平台应用开发框架", "dart": "编程语言",
    "array": "数组", "cache": "缓存", "class": "类", "object": "对象", "string": "字符串",
    "method": "方法", "variable": "变量", "function": "函数", "loop": "循环",
    "thread": "线程", "tree": "树", "node": "节点", "pointer": "指针", "map": "映射",
}
terms = set("""async|await|asynchronous|data structure|operating system|linked list|binary tree|hash table|object-oriented|cross-platform|runtime|database|programming language|source code|api|sdk|compiler|inheritance|constructor|recursion|recursive|algorithm|boolean|integer|interface|polymorphism|encapsulation|debug|framework|backend|frontend|fifo|lifo""".split("|"))
words = {}
form = re.compile(r"[a-z]+(?:[ '-][a-z]+)*")
with open(sys.argv[1], encoding="utf-8-sig", newline="") as source:
    for row in csv.DictReader(source):
        word = row["word"].lower()
        common = any(0 < int(row[k] or 0) <= 20000 for k in ("bnc", "frq"))
        if not (common or row["tag"] or word in extra or word in terms):
            continue
        if not form.fullmatch(word) or not row["translation"]:
            continue
        if word in words and word != row["word"]:
            continue
        meaning = " ".join(row["translation"].split())
        if word in extra:
            sense = ("[计算机] " if word != "hello" else "") + extra[word]
            meaning = sense + r"\n" + meaning
        variants = []
        for item in row["exchange"].split("/"):
            kind, _, value = item.lower().partition(":")
            if kind in ("p", "d", "i", "3", "s", "r", "t") and value != word and form.fullmatch(value):
                variants.append(value)
        words[word] = (row["phonetic"].strip(), meaning, "|".join(dict.fromkeys(variants)))

data = "".join("\t".join([word, *words[word]]) + "\n" for word in sorted(words))
dest = Path(__file__).resolve().parents[1] / "src/features/dictionary/ecdict.tsv.gz"
dest.write_bytes(gzip.compress(data.encode(), compresslevel=9, mtime=0))
print(len(words), "entries,", dest.stat().st_size, "bytes")
