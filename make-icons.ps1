Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path) {
  $bitmap = New-Object System.Drawing.Bitmap($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.Clear([System.Drawing.Color]::FromArgb(52, 82, 64))

  $ring = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 181, 151), [Math]::Max(2, [int]($size * 0.012)))
  $inner = [int]($size * 0.16)
  $outer = [int]($size * 0.30)
  $graphics.DrawEllipse($ring, $inner, $inner, $size - (2 * $inner), $size - (2 * $inner))
  $graphics.DrawEllipse($ring, $outer, $outer, $size - (2 * $outer), $size - (2 * $outer))

  $dotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(232, 244, 230))
  $dot = [int]($size * 0.055)
  $graphics.FillEllipse($dotBrush, [int]($size * 0.71), [int]($size * 0.24), $dot, $dot)

  $fontSize = [float]($size * 0.26)
  $font = New-Object System.Drawing.Font('Georgia', $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(247, 249, 242))
  $format = New-Object System.Drawing.StringFormat
  $format.Alignment = [System.Drawing.StringAlignment]::Center
  $format.LineAlignment = [System.Drawing.StringAlignment]::Center
  $rect = New-Object System.Drawing.RectangleF(0, [float]($size * 0.04), [float]$size, [float]($size * 0.92))
  $graphics.DrawString('SR', $font, $brush, $rect, $format)

  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
  $font.Dispose()
  $brush.Dispose()
  $ring.Dispose()
  $dotBrush.Dispose()
  $format.Dispose()
}

$dir = Join-Path $PSScriptRoot 'assets\icons'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
New-Icon 192 (Join-Path $dir 'icon-192.png')
New-Icon 512 (Join-Path $dir 'icon-512.png')
Write-Output 'Icons created.'
