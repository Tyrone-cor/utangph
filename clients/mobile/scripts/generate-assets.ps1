# Rasterize the teal-and-gold wallet used by both clients' Icons.tsx components.
Add-Type -AssemblyName System.Drawing
$assetDirectory = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../assets'))
$appConfig = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../app.json') -Raw | ConvertFrom-Json
$background = [System.Drawing.ColorTranslator]::FromHtml($appConfig.expo.android.adaptiveIcon.backgroundColor)

function Get-Color([string]$hex) {
    return [System.Drawing.ColorTranslator]::FromHtml($hex)
}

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
        $canvas.TranslateTransform(176, 176)
        $canvas.ScaleTransform(14, 14)
    } else {
        $canvas.Clear($background)
        $canvas.TranslateTransform(80, 80)
        $canvas.ScaleTransform(18, 18)
    }
    $bill = [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new(10, 14),
        [System.Drawing.PointF]::new(34, 5),
        [System.Drawing.PointF]::new(39, 16)
    )
    $innerBill = [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new(14, 14),
        [System.Drawing.PointF]::new(34, 9),
        [System.Drawing.PointF]::new(37, 16)
    )
    $gold = [System.Drawing.SolidBrush]::new((Get-Color '#ffd356'))
    $paleGold = [System.Drawing.SolidBrush]::new((Get-Color '#ffea92'))
    $billOutline = [System.Drawing.Pen]::new((Get-Color '#186657'), 1.5)
    $innerOutline = [System.Drawing.Pen]::new((Get-Color '#186657'), 1.2)
    $canvas.FillPolygon($gold, $bill)
    $canvas.DrawLines($billOutline, $bill)
    $canvas.FillPolygon($paleGold, $innerBill)
    $canvas.DrawLines($innerOutline, $innerBill)

    $gradient = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.PointF]::new(5, 13),
        [System.Drawing.PointF]::new(41, 44),
        (Get-Color '#00a18b'),
        (Get-Color '#007c72')
    )
    $outline = [System.Drawing.Pen]::new((Get-Color '#00625d'), 1.4)
    $seam = [System.Drawing.Pen]::new((Get-Color '#5dd5ba'), 1.5)
    $accent = [System.Drawing.SolidBrush]::new((Get-Color '#10bba0'))
    $stud = [System.Drawing.SolidBrush]::new((Get-Color '#ffe16b'))
    $body = New-RoundedPath 5 13 36 31 7
    $canvas.FillPath($gradient, $body)
    $canvas.DrawPath($outline, $body)
    $canvas.DrawLine($seam, 5, 20, 41, 20)
    $clasp = New-RoundedPath 29 25 15 10 4
    $canvas.FillPath($accent, $clasp)
    $canvas.DrawPath($outline, $clasp)
    $canvas.FillEllipse($stud, 33, 28, 4, 4)
    $bitmap.Save((Join-Path $assetDirectory $filename), [System.Drawing.Imaging.ImageFormat]::Png)
    $gold.Dispose(); $paleGold.Dispose(); $billOutline.Dispose(); $innerOutline.Dispose()
    $body.Dispose(); $clasp.Dispose(); $outline.Dispose(); $seam.Dispose()
    $gradient.Dispose(); $accent.Dispose(); $stud.Dispose()
    $canvas.Dispose(); $bitmap.Dispose()
}
Write-WalletIcon 'icon.png' $false
Write-WalletIcon 'adaptive-icon.png' $true

# Android notification icons are white silhouettes on transparency.
$notification = New-Object System.Drawing.Bitmap 96, 96
$drawing = [System.Drawing.Graphics]::FromImage($notification)
$drawing.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$drawing.Clear([System.Drawing.Color]::Transparent)
$drawing.ScaleTransform(2, 2)
$billShape = [System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new(10, 14),
    [System.Drawing.PointF]::new(34, 5),
    [System.Drawing.PointF]::new(39, 16)
)
$drawing.FillPolygon([System.Drawing.Brushes]::White, $billShape)
$walletShape = New-RoundedPath 5 13 36 31 7
$claspShape = New-RoundedPath 29 25 15 10 4
$drawing.FillPath([System.Drawing.Brushes]::White, $walletShape)
$drawing.FillPath([System.Drawing.Brushes]::White, $claspShape)
$drawing.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
$clearPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Transparent), 1.5
$drawing.DrawLine($clearPen, 6, 20, 40, 20)
$drawing.FillEllipse([System.Drawing.Brushes]::Transparent, 33, 28, 4, 4)
$notification.Save((Join-Path $assetDirectory 'notification-icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$walletShape.Dispose(); $claspShape.Dispose(); $clearPen.Dispose(); $drawing.Dispose(); $notification.Dispose()
