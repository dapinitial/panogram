# 0009: The link preview is a still image with a short clip of the reel beside it

**What.** A link to the site, pasted into Messages, Slack, WhatsApp or X, shows a picture: `public/og/share.png`
(1200 x 630). Beside it, `og:video` points at `public/og/share.mp4`: seven silent seconds of the reel (Pico de
Orizaba, Fly-by camera, Day story) that Messages plays muted and looping in the preview. The tags come from
`shareMeta` in `src/lib/share-meta.ts`, spread into the root layout's `metadata`. Pages that set their own
`openGraph` (a post, a profile) replace it whole, so a post's preview is still its own panorama, with no clip.

**How it was learned.** The owner saw an animated preview of https://darwin.so/ in Messages. Its HTML has an ordinary
still `og:image` (1200 x 630 PNG) plus `og:video`, `og:video:secure_url`, `og:video:width`, `og:video:height` and
`og:video:type` = `video/mp4`, pointing straight at an MP4 served with byte ranges. Apple does not document this:
it is what Messages was seen to do, and it may change.

**Why a video beside a still.** Every app reads `og:image`; most never play anything, and an animated GIF or APNG as
the image is drawn still by many of them (or not at all when large), and costs several times an MP4's bytes for the
same seconds. The still is what everyone sees; the clip is a bonus for the apps that play it.

**Addresses are absolute.** Next 16 resolves `og:image` against `metadataBase` but writes `og:video` exactly as given,
so `shareMeta` makes every address absolute on the layout's `metadataBase` itself.

**Needed in production.** `metadataBase` is `NEXT_PUBLIC_SITE_URL`, falling back to `http://localhost:3000`. Without
that setting on the deployment, every preview address points at localhost and no app can fetch the picture. Set it
to the site's public `https://` address (it is read at build time). The host is deliberately not taken from request
headers: that would make every page dynamic.

**Remaking the clip.** Against the dev server (`npm run dev`), with the deployment's brand settings in place (the
film draws the still brand logo in its corner; the current clip carries the one the dev server had):
1. Open `http://localhost:3000/lab/reel?export=1&camera=flyby&story=day` in Chrome at a 1200 x 630 viewport,
   device scale 1 (export mode fills the window, so no lab change is needed). No `markers=1`: its test markers are
   made up, one of them a rappel station. Hide Next's dev badge (`nextjs-portal { display: none }`).
2. For each frame from 30.0 s to 37.5 s at 30 fps (225 frames), `await window.__reel.frame(t)` (ask again if it
   returns `false`), then screenshot the viewport. The capture used `puppeteer-core` (installed outside the repo, in a
   scratch folder, so it is not a dependency) launching the installed Google Chrome headless with
   `--use-angle=metal`; check one frame shows the map, trail and HUD before going on (headless without WebGL draws no map).
3. Encode with the last half second cross-faded into the first frames, so the loop does not jump
   (frames `f0000.png` ... `f0224.png`):
   ```
   ffmpeg -framerate 30 -start_number 15 -i f%04d.png -framerate 30 -start_number 0 -i f%04d.png \
     -filter_complex "[0]trim=end_frame=210,setpts=PTS-STARTPTS,format=yuv420p[a];[1]trim=end_frame=15,setpts=PTS-STARTPTS,format=yuv420p[b];[a][b]xfade=transition=fade:duration=0.5:offset=6.5,format=yuv420p[v]" \
     -map "[v]" -an -c:v libx264 -preset slow -profile:v high -crf 23 -maxrate 3M -bufsize 6M \
     -pix_fmt yuv420p -r 30 -movflags +faststart share.mp4
   ```
   The clip starts at film second 30.5 and ends on second 30.47, so its last frame leads into its first.
   Keep it under 3 MB (raise `-crf` before shrinking anything else).
4. The poster is the clip's first frame (`f0015.png`), reduced to 256 colours to stay under 600 KB:
   `ffmpeg -i f0015.png -vf "split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a" share.png`.

**Rejected.** An animated GIF or APNG as `og:image` (above). Screen-recording the film as it plays (dropped or
half-loaded frames; the export hook draws every frame complete). Taking the host from the request.
