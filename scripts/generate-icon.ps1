param(
  [string]$OutputPath = "$PSScriptRoot\..\build\icon.png"
)

Add-Type -AssemblyName System.Drawing

$size = 512
$bitmap = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::Transparent)

function New-RoundedPath([float]$x, [float]$y, [float]$width, [float]$height, [float]$radius) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $diameter = $radius * 2
  $path.AddArc($x, $y, $diameter, $diameter, 180, 90)
  $path.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
  $path.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  return $path
}

$backgroundPath = New-RoundedPath 26 26 460 460 104
$backgroundBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  (New-Object System.Drawing.Point 60, 40),
  (New-Object System.Drawing.Point 450, 480),
  ([System.Drawing.Color]::FromArgb(255, 9, 139, 111)),
  ([System.Drawing.Color]::FromArgb(255, 4, 91, 75))
)
$graphics.FillPath($backgroundBrush, $backgroundPath)

$paperPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$paperPath.AddPolygon([System.Drawing.PointF[]]@(
  (New-Object System.Drawing.PointF 142, 91),
  (New-Object System.Drawing.PointF 296, 91),
  (New-Object System.Drawing.PointF 374, 169),
  (New-Object System.Drawing.PointF 374, 411),
  (New-Object System.Drawing.PointF 142, 411)
))
$paperPath.CloseFigure()
$paperBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(248, 255, 252))
$graphics.FillPath($paperBrush, $paperPath)

$foldPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$foldPath.AddPolygon([System.Drawing.PointF[]]@(
  (New-Object System.Drawing.PointF 296, 91),
  (New-Object System.Drawing.PointF 296, 169),
  (New-Object System.Drawing.PointF 374, 169)
))
$foldPath.CloseFigure()
$foldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(194, 235, 224))
$graphics.FillPath($foldBrush, $foldPath)

$leafPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$leafPath.AddBezier(183, 344, 186, 245, 250, 202, 336, 197)
$leafPath.AddBezier(336, 197, 329, 287, 274, 345, 183, 344)
$leafPath.CloseFigure()
$leafBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 8, 122, 99))
$graphics.FillPath($leafBrush, $leafPath)

$veinPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(230, 240, 255, 249), 10)
$veinPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$veinPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$graphics.DrawBezier($veinPen, 188, 349, 228, 290, 272, 248, 326, 211)

$outputDirectory = Split-Path -Parent $OutputPath
New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
$bitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)

$veinPen.Dispose()
$leafBrush.Dispose()
$leafPath.Dispose()
$foldBrush.Dispose()
$foldPath.Dispose()
$paperBrush.Dispose()
$paperPath.Dispose()
$backgroundBrush.Dispose()
$backgroundPath.Dispose()
$graphics.Dispose()
$bitmap.Dispose()

Write-Output "Generated $OutputPath"
