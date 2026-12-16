
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

// Generate PNG checksum
function crc32(buffer) {
    let crc = 0xffffffff;

    for (const byte of buffer) {
        crc ^= byte;

        for (let i = 0; i < 8; i++) {
            crc = (crc >>> 1) ^
                (0xedb88320 & -(crc & 1));
        }
    }

    return (crc ^ 0xffffffff) >>> 0;
}

// Generate PNG chunk
function chunk(type, data) {
    const name = Buffer.from(type);
    const length = Buffer.alloc(4);
    const checksum = Buffer.alloc(4);

    length.writeUInt32BE(data.length);

    checksum.writeUInt32BE(
        crc32(Buffer.concat([name, data]))
    );

    return Buffer.concat([
        length,
        name,
        data,
        checksum
    ]);
}

// Generate a valid PNG image
function createPNG(filename, width, height, color, random = false) {

    const header = Buffer.alloc(13);

    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header[8] = 8;
    header[9] = 2;

    const stride = width * 3 + 1;
    const pixels = Buffer.alloc(stride * height);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {

            const offset = y * stride + 1 + x * 3;

            for (let c = 0; c < 3; c++) {

                pixels[offset + c] = random
                    ? Math.floor(Math.random() * 256)
                    : color[c];
            }
        }
    }

    const image = Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk("IHDR", header),
        chunk("IDAT", zlib.deflateSync(pixels)),
        chunk("IEND", Buffer.alloc(0))
    ]);

    fs.writeFileSync(
        path.join(__dirname, filename),
        image
    );

    console.log(
        `${filename}: ${(image.length / 1024).toFixed(2)} KB`
    );
}

// Valid green profile photo
createPNG(
    "profile-photo-1.png",
    300,
    300,
    [22, 163, 74]
);

// Valid blue replacement photo
createPNG(
    "profile-photo-2.png",
    300,
    300,
    [37, 99, 235]
);

// Valid PNG larger than 5 MB
createPNG(
    "oversized-photo.png",
    1600,
    1600,
    [0, 0, 0],
    true
);

// Valid PNG between 4 MB and 5 MB
createPNG(
    "boundary-photo.png",
    1250,
    1250,
    [0, 0, 0],
    true
);

// Unsupported file format
fs.writeFileSync(
    path.join(__dirname, "invalid-file.txt"),
    "EcoPool Selenium invalid file upload test."
);

console.log("invalid-file.txt: Created");

console.log("\nAll testing fixtures generated successfully.");
