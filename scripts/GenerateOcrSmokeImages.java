import java.awt.Color;
import java.awt.Font;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;

/** Synthetic, non-personal OCR fixtures. Font is supplied locally, never downloaded here. */
public class GenerateOcrSmokeImages {
    public static void main(String[] args) throws Exception {
        if (args.length != 2) throw new IllegalArgumentException("font-file output-directory");
        Font font = Font.createFont(Font.TRUETYPE_FONT, new File(args[0])).deriveFont(44f);
        Path output = Path.of(args[1]);
        Files.createDirectories(output);
        String[] lines = {"지원 동기와 입사 후 목표를 작성해 주세요.",
                "팀 프로젝트에서 문제를 해결한 경험을 설명해 주세요.",
                "Backend Java Spring PostgreSQL 2026"};
        BufferedImage image = new BufferedImage(1600, 500, BufferedImage.TYPE_INT_RGB);
        var graphics = image.createGraphics();
        graphics.setColor(Color.WHITE);
        graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
        graphics.setColor(Color.BLACK);
        graphics.setFont(font);
        graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        for (int i = 0; i < lines.length; i++) graphics.drawString(lines[i], 50, 100 + i * 110);
        graphics.dispose();
        ImageIO.write(image, "png", output.resolve("clear.png").toFile());
        ImageIO.write(image, "jpg", output.resolve("clear.jpg").toFile());
        BufferedImage blurred = image;
        float[] kernel = new float[81];
        java.util.Arrays.fill(kernel, 1f / 81f);
        for (int pass = 0; pass < 3; pass++) {
            blurred = new java.awt.image.ConvolveOp(new java.awt.image.Kernel(9, 9, kernel),
                    java.awt.image.ConvolveOp.EDGE_NO_OP, null).filter(blurred, null);
        }
        ImageIO.write(blurred, "png", output.resolve("blurred.png").toFile());
        drawVariant(output, "small", 600, 180, font.deriveFont(14f), lines, false);
        drawVariant(output, "columns", 1600, 500, font.deriveFont(28f), lines, true);
        drawVariant(output, "twelve-megapixel", 6000, 2000, font, lines, false);
        var blank = new BufferedImage(300, 200, BufferedImage.TYPE_INT_RGB);
        var blankGraphics = blank.createGraphics();
        blankGraphics.setColor(Color.WHITE);
        blankGraphics.fillRect(0, 0, 300, 200);
        blankGraphics.dispose();
        ImageIO.write(blank, "png", output.resolve("blank.png").toFile());
        Files.writeString(output.resolve("expected.txt"), String.join("\n", lines) + "\n");
        System.out.println("Created synthetic PNG/JPEG and blank fixture; no personal data.");
    }

    private static void drawVariant(Path output, String name, int width, int height, Font font,
                                    String[] lines, boolean columns) throws Exception {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        var graphics = image.createGraphics();
        graphics.setColor(Color.WHITE);
        graphics.fillRect(0, 0, width, height);
        graphics.setColor(Color.BLACK);
        graphics.setFont(font);
        for (int i = 0; i < lines.length; i++) {
            int y = 40 + i * (font.getSize() + 25);
            graphics.drawString(lines[i], 25, y);
            if (columns) graphics.drawString("두 번째 문항: 경험을 작성해 주세요.", 900, y);
        }
        graphics.dispose();
        ImageIO.write(image, "png", output.resolve(name + ".png").toFile());
        image.flush();
    }
}
