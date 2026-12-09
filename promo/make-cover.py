# The itch.io cover (630 x 500): one strider from the dune armour fight (a still staged by
# promo/cover-capture.mjs) with the end card's
# title in the sky above it ("Vector Space" alone). Lines are thickened before the scale down so they stay bright.
import os
from PIL import Image, ImageFilter, ImageChops, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__)); F = os.path.join(HERE, 'out', 'moonstory')
bg = Image.open(os.path.join(HERE, 'out', 'cover-source.png')).convert('RGB')   # a still from promo/cover-capture.mjs
bg = bg.crop((327, 4, 1603, 1017)).filter(ImageFilter.MaxFilter(3))
bg = ImageEnhance.Brightness(bg.resize((630, 500), Image.LANCZOS)).enhance(1.5)
card = Image.open(os.path.join(F, 'f03330.jpg')).convert('RGB')
card.paste((0, 0, 0), (780, 420, 1140, 540))   # "Agent X" left out
title = card.crop((200, 215, 1720, 480)).filter(ImageFilter.MaxFilter(5))   # "Vector Space"
w = 590; title = title.resize((w, round(title.height * w / title.width)), Image.LANCZOS)
title = ImageEnhance.Brightness(title).enhance(1.25)
# A soft dark band behind the title so the canyon lines do not run through the letters.
band = Image.new('L', (630, 500), 0); y0 = 26
for y in range(500):
    d = ((y0 + title.height + 4) - y) / 24; band.paste(int(max(0, min(1, d)) * 200), (0, y, 630, y + 1))
bg = Image.composite(Image.new('RGB', (630, 500)), bg, band)
layer = Image.new('RGB', (630, 500)); layer.paste(title, ((630 - w) // 2, y0))
out = ImageChops.lighter(bg, layer)
out.save(os.path.join(HERE, 'out', 'vector-space-itch-cover.png'))
print('wrote promo/out/vector-space-itch-cover.png', out.size)
