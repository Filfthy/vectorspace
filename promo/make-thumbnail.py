# The YouTube thumbnail (1280 x 720): the itch cover's strider still (promo/out/cover-source.png,
# from promo/cover-capture.mjs) framed 16:9, with "Vector Space" from the montage's out-now end card
# (promo/out/montage3) in the sky above it. Thumbnails are seen small, so the lines are thickened
# before the scale down. Separate from make-cover.py so the itch cover is never rebuilt by accident.
#   python promo/make-thumbnail.py   writes promo/out/vector-space-youtube-thumbnail.png
import os
from PIL import Image, ImageFilter, ImageChops, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__))
TW, TH = 1280, 720
bg = Image.open(os.path.join(HERE, 'out', 'cover-source.png')).convert('RGB')
bg = bg.crop((60, 4, 1860, 1017)).filter(ImageFilter.MaxFilter(5))
bg = ImageEnhance.Brightness(bg.resize((TW, TH), Image.LANCZOS)).enhance(1.4)
card = Image.open(os.path.join(HERE, 'out', 'montage3', 'f03760.jpg')).convert('RGB')
title = card.crop((215, 195, 1705, 445)).filter(ImageFilter.MaxFilter(7))   # "Vector Space" alone
w = 1120; title = title.resize((w, round(title.height * w / title.width)), Image.LANCZOS)
title = ImageEnhance.Brightness(title).enhance(1.25)
# A soft dark band behind the title so the strider and the stars do not run through the letters.
band = Image.new('L', (TW, TH), 0); y0 = 16
for y in range(TH):
    d = ((y0 + title.height + 6) - y) / 40; band.paste(int(max(0, min(1, d)) * 200), (0, y, TW, y + 1))
bg = Image.composite(Image.new('RGB', (TW, TH)), bg, band)
layer = Image.new('RGB', (TW, TH)); layer.paste(title, ((TW - w) // 2, y0))
out = ImageChops.lighter(bg, layer)
out.save(os.path.join(HERE, 'out', 'vector-space-youtube-thumbnail.png'))
print('wrote promo/out/vector-space-youtube-thumbnail.png', out.size)
