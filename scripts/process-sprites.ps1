param(
    [Parameter(Mandatory=$true)]
    [string]$InputPath,

    [Parameter(Mandatory=$true)]
    [string]$OutputPath,

    [int]$CanvasSize = 512,
    [int]$FootBaselineY = 472,
    [int]$TargetHeight = 388,
    [int]$MaxWidth = 430
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$csharpCode = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class SpriteProcessor
{
    public static void Process(
        string inputPath,
        string outputPath,
        int canvasSize,
        int footBaselineY,
        int targetHeight,
        int maxWidth)
    {
        using (var srcRaw = new Bitmap(inputPath))
        using (var src = new Bitmap(srcRaw.Width, srcRaw.Height, PixelFormat.Format32bppArgb))
        {
            using (var g = Graphics.FromImage(src))
            {
                g.DrawImage(srcRaw, 0, 0, srcRaw.Width, srcRaw.Height);
            }

            int w = src.Width;
            int h = src.Height;
            var rect = new Rectangle(0, 0, w, h);
            var data = src.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int stride = data.Stride;
            int totalBytes = Math.Abs(stride) * h;
            byte[] buf = new byte[totalBytes];
            Marshal.Copy(data.Scan0, buf, 0, totalBytes);

            // 1. 采样四边角落与边缘像素，计算背景主色中位数
            var rSamples = new List<int>();
            var gSamples = new List<int>();
            var bSamples = new List<int>();

            int step = Math.Max(1, Math.Min(w, h) / 32);
            for (int x = 0; x < w; x += step)
            {
                AddSample(buf, stride, x, 0, rSamples, gSamples, bSamples);
                AddSample(buf, stride, x, h - 1, rSamples, gSamples, bSamples);
            }
            for (int y = 0; y < h; y += step)
            {
                AddSample(buf, stride, 0, y, rSamples, gSamples, bSamples);
                AddSample(buf, stride, w - 1, y, rSamples, gSamples, bSamples);
            }

            rSamples.Sort(); gSamples.Sort(); bSamples.Sort();
            int bgR = rSamples[rSamples.Count / 2];
            int bgG = gSamples[gSamples.Count / 2];
            int bgB = bSamples[bSamples.Count / 2];

            bool isMagentaBg = (Math.Min(bgR, bgB) - bgG) > 60;

            bool[] isBg = new bool[w * h];
            var queue = new Queue<int>();

            Func<int, int, bool> isOuterBgCandidate = (r, idx) =>
            {
                int bVal = buf[idx];
                int gVal = buf[idx + 1];
                int rVal = buf[idx + 2];
                int dr = rVal - bgR;
                int dg = gVal - bgG;
                int db = bVal - bgB;
                double dist = Math.Sqrt(dr * dr + dg * dg + db * db);
                if (dist < 82.0) return true;
                if (isMagentaBg)
                {
                    int magDom = Math.Min(rVal, bVal) - gVal;
                    if (magDom > 52 && rVal > 135 && bVal > 135 && gVal < 145) return true;
                }
                return false;
            };

            // 从四条边界发起连通域泛洪
            Action<int, int> tryEnqueue = (x, y) =>
            {
                int p = y * w + x;
                if (isBg[p]) return;
                int idx = y * stride + x * 4;
                if (isOuterBgCandidate(0, idx))
                {
                    isBg[p] = true;
                    queue.Enqueue(p);
                }
            };

            for (int x = 0; x < w; x++) { tryEnqueue(x, 0); tryEnqueue(x, h - 1); }
            for (int y = 0; y < h; y++) { tryEnqueue(0, y); tryEnqueue(w - 1, y); }

            // 若是纯洋红背景，额外把手臂/道具封闭缝隙里的极纯洋红背景也纳入种子
            if (isMagentaBg)
            {
                for (int y = 1; y < h - 1; y++)
                {
                    for (int x = 1; x < w - 1; x++)
                    {
                        int p = y * w + x;
                        if (isBg[p]) continue;
                        int idx = y * stride + x * 4;
                        int bVal = buf[idx];
                        int gVal = buf[idx + 1];
                        int rVal = buf[idx + 2];
                        int dr = rVal - bgR;
                        int dg = gVal - bgG;
                        int db = bVal - bgB;
                        double dist = Math.Sqrt(dr * dr + dg * dg + db * db);
                        int magDom = Math.Min(rVal, bVal) - gVal;
                        if (dist < 52.0 && magDom > 105)
                        {
                            isBg[p] = true;
                            queue.Enqueue(p);
                        }
                    }
                }
            }

            int[] dx4 = { 1, -1, 0, 0 };
            int[] dy4 = { 0, 0, 1, -1 };

            while (queue.Count > 0)
            {
                int cur = queue.Dequeue();
                int cx = cur % w;
                int cy = cur / w;

                for (int d = 0; d < 4; d++)
                {
                    int nx = cx + dx4[d];
                    int ny = cy + dy4[d];
                    if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                    int np = ny * w + nx;
                    if (isBg[np]) continue;
                    int nIdx = ny * stride + nx * 4;
                    if (isOuterBgCandidate(0, nIdx))
                    {
                        isBg[np] = true;
                        queue.Enqueue(np);
                    }
                }
            }

            // 将背景像素完全置透明
            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    if (isBg[y * w + x])
                    {
                        int idx = y * stride + x * 4;
                        buf[idx] = 0;
                        buf[idx + 1] = 0;
                        buf[idx + 2] = 0;
                        buf[idx + 3] = 0;
                    }
                }
            }

            // 2. 对紧贴透明背景的 3px 边缘带做抗锯齿平滑羽化与洋红去溢色（Despill）
            int[] distToBg = new int[w * h];
            for (int i = 0; i < distToBg.Length; i++) distToBg[i] = isBg[i] ? 0 : 99;

            for (int pass = 1; pass <= 3; pass++)
            {
                for (int y = 0; y < h; y++)
                {
                    for (int x = 0; x < w; x++)
                    {
                        int p = y * w + x;
                        if (distToBg[p] <= pass) continue;
                        for (int d = 0; d < 4; d++)
                        {
                            int nx = x + dx4[d];
                            int ny = y + dy4[d];
                            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                            if (distToBg[ny * w + nx] == pass - 1)
                            {
                                distToBg[p] = pass;
                                break;
                            }
                        }
                    }
                }
            }

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    int p = y * w + x;
                    int band = distToBg[p];
                    if (band < 1 || band > 3) continue;

                    int idx = y * stride + x * 4;
                    int bVal = buf[idx];
                    int gVal = buf[idx + 1];
                    int rVal = buf[idx + 2];
                    int aVal = buf[idx + 3];
                    if (aVal == 0) continue;

                    int dr = rVal - bgR;
                    int dg = gVal - bgG;
                    int db = bVal - bgB;
                    double dist = Math.Sqrt(dr * dr + dg * dg + db * db);

                    if (isMagentaBg)
                    {
                        int magDom = Math.Min(rVal, bVal) - gVal;
                        if (band == 1 && (dist < 145.0 || magDom > 18))
                        {
                            // 外缘最外 1px 混合紫边：按距离平滑衰减透明度并清除紫红溢色
                            double keep = Math.Max(0.0, Math.Min(1.0, (dist - 85.0) / 95.0));
                            if (magDom > 24) keep *= 0.45;
                            aVal = (int)Math.Round(aVal * keep);
                        }
                        else if (band == 2 && magDom > 20)
                        {
                            double keep = Math.Max(0.25, Math.Min(1.0, 1.0 - (magDom - 20) / 140.0));
                            aVal = (int)Math.Round(aVal * keep);
                        }

                        // Despill：压制洋红溢色，使外描边保持干净的深棕色
                        if (magDom > 6)
                        {
                            int clampCap = Math.Min(255, gVal + 8);
                            int newR = Math.Min(rVal, (rVal + clampCap * 2) / 3);
                            int newB = Math.Min(bVal, (bVal + clampCap * 2) / 3);
                            buf[idx + 2] = (byte)Math.Max(0, newR);
                            buf[idx] = (byte)Math.Max(0, newB);
                        }
                        buf[idx + 3] = (byte)Math.Max(0, Math.Min(255, aVal));
                    }
                    else if (band == 1 && dist < 115.0)
                    {
                        double keep = Math.Max(0.0, Math.Min(1.0, (dist - 75.0) / 50.0));
                        buf[idx + 3] = (byte)Math.Round(aVal * keep);
                    }
                }
            }

            // 3. 清除微小孤立噪点（仅保留最大主体连通块以及距离主体较近的有效大块，如飘浮小星星）
            bool[] visited = new bool[w * h];
            var components = new List<List<int>>();
            int largestSize = 0;

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    int p = y * w + x;
                    if (visited[p]) continue;
                    int a = buf[y * stride + x * 4 + 3];
                    if (a < 20) continue;

                    var comp = new List<int>();
                    var q = new Queue<int>();
                    visited[p] = true;
                    q.Enqueue(p);
                    while (q.Count > 0)
                    {
                        int cur = q.Dequeue();
                        comp.Add(cur);
                        int cx = cur % w;
                        int cy = cur / w;
                        for (int d = 0; d < 4; d++)
                        {
                            int nx = cx + dx4[d];
                            int ny = cy + dy4[d];
                            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                            int np = ny * w + nx;
                            if (visited[np]) continue;
                            if (buf[ny * stride + nx * 4 + 3] >= 20)
                            {
                                visited[np] = true;
                                q.Enqueue(np);
                            }
                        }
                    }
                    if (comp.Count > largestSize) largestSize = comp.Count;
                    components.Add(comp);
                }
            }

            // 移除面积过小的边缘杂点（小于 45 像素）
            int minCompPixels = Math.Max(45, largestSize / 600);
            foreach (var comp in components)
            {
                if (comp.Count < minCompPixels)
                {
                    foreach (int p in comp)
                    {
                        int x = p % w;
                        int y = p / w;
                        int idx = y * stride + x * 4;
                        buf[idx] = 0;
                        buf[idx + 1] = 0;
                        buf[idx + 2] = 0;
                        buf[idx + 3] = 0;
                    }
                }
            }

            // 4. 计算干净包围盒
            int minX = w, minY = h, maxX = -1, maxY = -1;
            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    if (buf[y * stride + x * 4 + 3] > 28)
                    {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }

            Marshal.Copy(buf, 0, data.Scan0, totalBytes);
            src.UnlockBits(data);

            if (maxX < minX || maxY < minY)
            {
                throw new InvalidOperationException("去背后未检测到有效角色像素：" + inputPath);
            }

            int cropW = maxX - minX + 1;
            int cropH = maxY - minY + 1;

            // 5. 按统一高度与最大宽度等比缩放，强制脚底对齐 footBaselineY、水平居中
            double scaleByH = (double)targetHeight / cropH;
            double scaleByW = (double)maxWidth / cropW;
            double scale = Math.Min(scaleByH, scaleByW);

            int drawW = Math.Max(1, (int)Math.Round(cropW * scale));
            int drawH = Math.Max(1, (int)Math.Round(cropH * scale));

            // 防止顶部超出画布
            if (footBaselineY - drawH < 16)
            {
                double maxAllowedH = footBaselineY - 16;
                scale = Math.Min(scale, maxAllowedH / cropH);
                drawW = Math.Max(1, (int)Math.Round(cropW * scale));
                drawH = Math.Max(1, (int)Math.Round(cropH * scale));
            }

            int destX = (canvasSize - drawW) / 2;
            int destY = footBaselineY - drawH;

            string outDir = Path.GetDirectoryName(outputPath);
            if (!string.IsNullOrEmpty(outDir)) Directory.CreateDirectory(outDir);

            using (var dest = new Bitmap(canvasSize, canvasSize, PixelFormat.Format32bppArgb))
            using (var g = Graphics.FromImage(dest))
            {
                g.Clear(Color.Transparent);
                g.CompositingMode = CompositingMode.SourceCopy;
                g.CompositingQuality = CompositingQuality.HighQuality;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;

                using (var wrapMode = new ImageAttributes())
                {
                    wrapMode.SetWrapMode(WrapMode.TileFlipXY);
                    g.DrawImage(
                        src,
                        new Rectangle(destX, destY, drawW, drawH),
                        minX,
                        minY,
                        cropW,
                        cropH,
                        GraphicsUnit.Pixel,
                        wrapMode);
                }

                dest.Save(outputPath, ImageFormat.Png);
            }
        }
    }

    private static void AddSample(byte[] buf, int stride, int x, int y, List<int> rs, List<int> gs, List<int> bs)
    {
        int idx = y * stride + x * 4;
        bs.Add(buf[idx]);
        gs.Add(buf[idx + 1]);
        rs.Add(buf[idx + 2]);
    }
}
"@

Add-Type -TypeDefinition $csharpCode -ReferencedAssemblies System.Drawing
[SpriteProcessor]::Process($InputPath, $OutputPath, $CanvasSize, $FootBaselineY, $TargetHeight, $MaxWidth)
Write-Output "OK: $OutputPath"
