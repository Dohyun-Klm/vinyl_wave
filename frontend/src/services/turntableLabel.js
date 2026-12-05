export function paintLabelArtwork(context, size, image) {
  const { naturalWidth: width, naturalHeight: height, src } = image
  // YouTube's 4:3 HQ thumbnail can pad a 16:9 frame, leaving a square album cover inside it.
  const paddedThumbnail = src.startsWith('https://i.ytimg.com/') && src.endsWith('/hqdefault.jpg') && width * 3 === height * 4
  const side = paddedThumbnail ? width * 9 / 16 : Math.min(width, height)
  const radius = size / 2

  context.clearRect(0, 0, size, size)
  context.save()
  context.beginPath()
  context.arc(radius, radius, radius, 0, Math.PI * 2)
  context.clip()
  context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size)
  context.restore()
}
