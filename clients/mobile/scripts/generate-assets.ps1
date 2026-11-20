# Rasterize the existing web wallet mark with Windows' built-in drawing library.
# Run from any directory; no downloaded fonts or image dependencies are needed.
Add-Type -AssemblyName System.Drawing
$assetDirectory = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../assets'))
New-Item -ItemType Directory -Path $assetDirectory -Force | Out-Null

function New-RoundedPath([float]$x, [float]$y, [float]$width, [float]$height, [float]$radius) {
    $shape = New-Object System.Drawing.Drawing2D.GraphicsPath
    $diameter = $radius * 2
    $shape.AddArc($x, $y, $diameter, $diameter, 180, 90)
    $shape.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
    $shape.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
    $shape.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
    $shape.CloseFigure()
    return $shape
}

function Write-WalletIcon([string]$filename, [bool]$adaptive) {
    $bitmap = New-Object System.Drawing.Bitmap 1024, 1024
    $canvas = [System.Drawing.Graphics]::FromImage($bitmap)
    $canvas.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    if ($adaptive) {
        $canvas.Clear([System.Drawing.Color]::Transparent)
        $canvas.TranslateTransform(128, 128)
        $canvas.ScaleTransform(12, 12)
    } else {
        $canvas.Clear([System.Drawing.ColorTranslator]::FromHtml('#e4f4ec'))
        $canvas.ScaleTransform(16, 16)
    }
    $outline = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#05685f')), 2
    $noteOutline = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#0b7669')), 2
    $seam = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml('#40b49b')), 2
    $note = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#ffdb68'))
    $wallet = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#008a7a'))
    $clasp = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#11b49c'))
    $button = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#ffe273'))
    $points = [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new(15, 22),
        [System.Drawing.PointF]::new(45, 10),
        [System.Drawing.PointF]::new(50, 25)
    )
    $canvas.FillPolygon($note, $points)
    $canvas.DrawLines($noteOutline, $points)
    $body = New-RoundedPath 10 21 44 34 8
    $canvas.FillPath($wallet, $body)
    $canvas.DrawPath($outline, $body)
    $canvas.DrawLine($seam, 10, 29, 54, 29)
    $flap = New-RoundedPath 40 34 17 12 4
    $canvas.FillPath($clasp, $flap)
    $canvas.DrawPath($outline, $flap)
    $canvas.FillEllipse($button, 44, 38, 4, 4)
    $bitmap.Save((Join-Path $assetDirectory $filename), [System.Drawing.Imaging.ImageFormat]::Png)
    $body.Dispose(); $flap.Dispose()
    $outline.Dispose(); $noteOutline.Dispose(); $seam.Dispose()
    $note.Dispose(); $wallet.Dispose(); $clasp.Dispose(); $button.Dispose()
    $canvas.Dispose(); $bitmap.Dispose()
}

Write-WalletIcon 'icon.png' $false
Write-WalletIcon 'adaptive-icon.png' $true

# Android status-bar icons use a white silhouette on transparency.
$notification = New-Object System.Drawing.Bitmap 96, 96
$drawing = [System.Drawing.Graphics]::FromImage($notification)
$drawing.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$drawing.Clear([System.Drawing.Color]::Transparent)
$white = [System.Drawing.Brushes]::White
$drawing.FillPolygon($white, [System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new(21, 25),
    [System.Drawing.PointF]::new(67, 10),
    [System.Drawing.PointF]::new(74, 25)
))
$walletShape = New-RoundedPath 12 27 69 55 11
$drawing.FillPath($white, $walletShape)
$drawing.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
$clearPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Transparent), 3
$drawing.DrawLine($clearPen, 13, 40, 80, 40)
$drawing.FillEllipse([System.Drawing.Brushes]::Transparent, 66, 52, 7, 7)
$notification.Save((Join-Path $assetDirectory 'notification-icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$walletShape.Dispose(); $clearPen.Dispose(); $drawing.Dispose(); $notification.Dispose()
