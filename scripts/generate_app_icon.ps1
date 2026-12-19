param()
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName PresentationCore,WindowsBase
[xml]$svg=[IO.File]::ReadAllText((Join-Path $root 'res\app_icon.svg'))
$brushConverter=New-Object Windows.Media.BrushConverter

function Get-IconBrush([string]$Color) {
    if (!$Color -or $Color -eq 'none') { return $null }
    return $brushConverter.ConvertFromInvariantString($Color)
}

function Draw-IconElement($Element,$Context,[int]$Size) {
    if ($Element -isnot [Xml.XmlElement]) { return }
    $minimum=$Element.GetAttribute('data-min-size')
    $maximum=$Element.GetAttribute('data-max-size')
    if (($minimum -and $Size -lt [int]$minimum) -or
        ($maximum -and $Size -gt [int]$maximum)) { return }
    if ($Element.LocalName -eq 'g') {
        foreach ($child in $Element.ChildNodes) { Draw-IconElement $child $Context $Size }
        return
    }
    $fill=Get-IconBrush $Element.GetAttribute('fill')
    $pen=$null
    $stroke=Get-IconBrush $Element.GetAttribute('stroke')
    if ($stroke) {
        $width=1.0
        if ($Element.HasAttribute('stroke-width')) { $width=[double]::Parse($Element.GetAttribute('stroke-width'),[Globalization.CultureInfo]::InvariantCulture) }
        $pen=New-Object Windows.Media.Pen $stroke,$width
        $pen.StartLineCap=[Windows.Media.PenLineCap]::Round
        $pen.EndLineCap=[Windows.Media.PenLineCap]::Round
        $pen.LineJoin=[Windows.Media.PenLineJoin]::Round
    }
    switch ($Element.LocalName) {
        'rect' {
            $rectangle=New-Object Windows.Rect ([double]$Element.x),([double]$Element.y),([double]$Element.width),([double]$Element.height)
            $radius=0.0
            if ($Element.HasAttribute('rx')) { $radius=[double]$Element.rx }
            $Context.DrawRoundedRectangle($fill,$pen,$rectangle,$radius,$radius)
        }
        'circle' {
            $center=New-Object Windows.Point ([double]$Element.cx),([double]$Element.cy)
            $Context.DrawEllipse($fill,$pen,$center,[double]$Element.r,[double]$Element.r)
        }
        {$_ -in @('polyline','polygon')} {
            $coordinates=@([regex]::Matches($Element.GetAttribute('points'),'-?[0-9]+(?:\.[0-9]+)?') |
                ForEach-Object {[double]::Parse($_.Value,[Globalization.CultureInfo]::InvariantCulture)})
            if ($coordinates.Count -lt 4 -or $coordinates.Count % 2) { throw 'Invalid icon point list.' }
            $geometry=New-Object Windows.Media.StreamGeometry
            $drawing=$geometry.Open()
            try {
                $closed=$Element.LocalName -eq 'polygon'
                $drawing.BeginFigure((New-Object Windows.Point $coordinates[0],$coordinates[1]),$closed,$closed)
                for ($point=2;$point -lt $coordinates.Count;$point+=2) {
                    $drawing.LineTo((New-Object Windows.Point $coordinates[$point],$coordinates[$point+1]),$true,$false)
                }
            } finally { $drawing.Close() }
            $geometry.Freeze()
            $Context.DrawGeometry($fill,$pen,$geometry)
        }
        'path' { $Context.DrawGeometry($fill,$pen,[Windows.Media.Geometry]::Parse($Element.GetAttribute('d'))) }
        default { throw ('Unsupported icon element: '+$Element.LocalName) }
    }
}

$frames=New-Object 'Collections.Generic.List[byte[]]'
$sizes=@(16,24,32,48,64,128,256)
foreach($size in $sizes){
    $visual=New-Object Windows.Media.DrawingVisual
    $context=$visual.RenderOpen()
    try {
        $context.PushTransform((New-Object Windows.Media.ScaleTransform ($size/256.0),($size/256.0)))
        foreach ($element in $svg.DocumentElement.ChildNodes) { Draw-IconElement $element $context $size }
        $context.Pop()
    } finally {$context.Close()}
    $bitmap=New-Object Windows.Media.Imaging.RenderTargetBitmap $size,$size,96,96,([Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($visual)
    $encoder=New-Object Windows.Media.Imaging.PngBitmapEncoder
    $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream=New-Object IO.MemoryStream
    try {$encoder.Save($stream);$frames.Add($stream.ToArray())} finally {$stream.Dispose()}
}
# Windows Vista and later accept PNG-compressed entries at every ICO size.
$output=New-Object IO.MemoryStream
$writer=New-Object IO.BinaryWriter $output
try {
    $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]$sizes.Count)
    $offset=6+16*$sizes.Count
    for($i=0;$i -lt $sizes.Count;$i++){
        $dimension=if($sizes[$i] -eq 256){0}else{$sizes[$i]}
        $writer.Write([byte]$dimension);$writer.Write([byte]$dimension)
        $writer.Write([byte]0);$writer.Write([byte]0)
        $writer.Write([uint16]1);$writer.Write([uint16]32)
        $writer.Write([uint32]$frames[$i].Length);$writer.Write([uint32]$offset)
        $offset+=$frames[$i].Length
    }
    foreach($frame in $frames){$writer.Write($frame)}
    $writer.Flush()
    [IO.File]::WriteAllBytes((Join-Path $root 'res\app_icon.ico'),$output.ToArray())
} finally {$writer.Dispose();$output.Dispose()}
Write-Host 'Generated MCU firmware-write icon:16/24/32/48/64/128/256 pixels.'
