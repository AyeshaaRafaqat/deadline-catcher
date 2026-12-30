"""Urdu script to Roman Urdu, for the words that matter in a deadline.

A browser writes Urdu speech in Urdu script. The backup rules and the evidence gate read Roman Urdu, so the date words, verbs,
course letters and numbers are rewritten here. A word that is not in the list stays as it is, and the agents can still read it.
"""
import re

SCRIPT = re.compile(r"[\u0600-\u06ff]")
FIX = str.maketrans({"ك": "ک", "ي": "ی", "ى": "ی", "ه": "ہ", "ة": "ہ", "،": ",", "۔": ".", "؟": "?", "؛": ";", "\u200c": " ", "\u200f": "",
                     **{c: str(i) for i, c in enumerate("۰۱۲۳۴۵۶۷۸۹")}, **{c: str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")}})
LETTERS = {"اے": "A", "بی": "B", "سی": "C", "ڈی": "D", "ای": "E", "ایف": "F", "جی": "G", "ایچ": "H", "آئی": "I", "جے": "J", "ایل": "L", "ایم": "M", "این": "N",
           "او": "O", "پی": "P", "کیو": "Q", "آر": "R", "ایس": "S", "ٹی": "T", "یو": "U", "وی": "V", "ایکس": "X", "وائی": "Y"}
NUMBERS = ("ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس "
           "اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس اکتیس").split()
WORDS = dict(pair.split("=") for pair in """
کل=kal|پرسوں=parson|آج=aaj|ہوگا=hoga|ہوگی=hogi|ہوں گے=honge|ہونگے=honge|تھا=tha|تھی=thi|تھے=thay|ہوا=hua|گیا=gaya|گئی=gayi|گئے=gaye|ہے=hai|ہیں=hain|ہوں=hoon
کرنا=karna|کرنی=karni|کرو=karo|کریں=karein|کر=kar|دیا=diya|دی=di|دینا=dena|دینی=deni|رکھا=rakha|رکھی=rakhi|جمع=jama|تک=tak|کو=ko|کا=ka|کی=ki|کے=ke|میں=mein|سے=se|پر=par|اور=aur|یا=ya|لیکن=lekin|نہیں=nahi|اگر=agar|شاید=shayad|کب=kab|کیا=kya|میرا=mera|میری=meri|میرے=mere|صبح=subah|شام=shaam|رات=raat|بجے=baje|تاریخ=tareekh|دن=din|بعد=baad
اگلا=agla|اگلی=agli|اگلے=agle|ہفتہ=hafta|ہفتے=hafte|اس=is|سب=sab|یہ=yeh|وہ=woh|کلاس=class|سر=sir|میڈم=madam
پیر=Monday|سوموار=Monday|منگل=Tuesday|بدھ=Wednesday|جمعرات=Thursday|جمعہ=Friday|جمعے=Friday|اتوار=Sunday|منڈے=Monday|ٹیوزڈے=Tuesday|وینزڈے=Wednesday|تھرسڈے=Thursday|فرائیڈے=Friday|سیٹرڈے=Saturday|سنڈے=Sunday
جنوری=January|فروری=February|مارچ=March|اپریل=April|مئی=May|جون=June|جولائی=July|اگست=August|ستمبر=September|اکتوبر=October|نومبر=November|دسمبر=December
کوئز=quiz|کویز=quiz|اسائنمنٹ=assignment|اسائمنٹ=assignment|پروجیکٹ=project|پراجیکٹ=project|مڈ ٹرم=midterm|مڈٹرم=midterm|فائنل=final|امتحان=exam|ایگزام=exam|پیپر=paper|وائیوا=viva|وائوا=viva|پریزنٹیشن=presentation|پریزینٹیشن=presentation|رپورٹ=report|لیب=lab|ہوم ورک=homework|ڈیڈ لائن=deadline|ڈیڈلائن=deadline|سبمٹ=submit|چیپٹر=chapter|پوسٹ پون=postponed|پوسٹپون=postponed|ملتوی=postponed|کینسل=cancelled|منسوخ=cancelled|میچ=match|کرکٹ=cricket
""".strip().replace("\n", "|").split("|"))


def _any(words):
    return "|".join(sorted(map(re.escape, words), key=len, reverse=True))


EDGE, END = r"(?<![\w\u0600-\u06ff])", r"(?![\w\u0600-\u06ff])"
MONTH = "|".join(w for w, r in WORDS.items() if re.fullmatch("January|February|March|April|May|June|July|August|September|October|November|December", r))
RUN = re.compile(rf"{EDGE}(?:{_any(LETTERS)})(?:\s+(?:{_any(LETTERS)}))+{END}")
COUNT = re.compile(rf"{EDGE}({_any(NUMBERS)})(?=\s+(?:{MONTH}|تاریخ|دن|بجے){END})")
WORD = re.compile(rf"{EDGE}(?:{_any(WORDS)}){END}")


def roman(text):
    if not SCRIPT.search(text):
        return text
    t = re.sub(r"[\u064b-\u065f\u0670]", "", text.translate(FIX))
    t = re.sub(r"ہو\s+(گا|گی)", r"ہو\1", t)
    t = COUNT.sub(lambda m: str(NUMBERS.index(m[1]) + 1), t)
    t = RUN.sub(lambda m: "".join(LETTERS[w] for w in m[0].split()), t)
    return WORD.sub(lambda m: WORDS[m[0]], t)
