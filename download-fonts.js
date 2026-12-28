const https = require('https');
const fs = require('fs');
const path = require('path');

// Variable fonts: one file per script subset covering weights 400-800.
// Manrope sets all text, so it needs cyrillic + cyrillic-ext (Өө Үү) and
// latin-ext (₮). Unbounded has no Mongolian letters and is only used for
// Latin/digits (wordmark, numerals), so only its latin subset is needed.
// See css/local-fonts.css for the matching unicode-ranges.
const fontFiles = [
    {
        url: 'https://fonts.gstatic.com/s/unbounded/v12/Yq6W-LOTXCb04q32xlpwu8Zf.woff2',
        dest: 'public/assets/fonts/unbounded-variable-latin.woff2'
    },
    {
        url: 'https://fonts.gstatic.com/s/manrope/v20/xn7gYHE41ni1AdIRggexSg.woff2',
        dest: 'public/assets/fonts/manrope-variable-latin.woff2'
    },
    {
        url: 'https://fonts.gstatic.com/s/manrope/v23/xn7gYHE41ni1AdIRggmxSuXd.woff2',
        dest: 'public/assets/fonts/manrope-variable-latin-ext.woff2'
    },
    {
        url: 'https://fonts.gstatic.com/s/manrope/v23/xn7gYHE41ni1AdIRggOxSuXd.woff2',
        dest: 'public/assets/fonts/manrope-variable-cyrillic.woff2'
    },
    {
        url: 'https://fonts.gstatic.com/s/manrope/v23/xn7gYHE41ni1AdIRggqxSuXd.woff2',
        dest: 'public/assets/fonts/manrope-variable-cyrillic-ext.woff2'
    },
];

// Function to download a file
const downloadFile = (url, dest) => {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        https.get(url, (response) => {
            response.pipe(file);
            file.on('finish', () => {
                file.close(() => {
                    console.log(`Downloaded: ${dest}`);
                    resolve();
                });
            });
        }).on('error', (err) => {
            fs.unlink(dest, () => { });
            console.error(`Error downloading ${url}:`, err.message);
            reject(err);
        });
    });
};

// Download all fonts
const downloadFonts = async () => {
    console.log('Downloading font files...');

    for (const font of fontFiles) {
        try {
            await downloadFile(font.url, font.dest);
        } catch (error) {
            console.error(`Failed to download ${font.url}:`, error);
        }
    }

    console.log('All fonts downloaded successfully!');
};

// Create font directory if it doesn't exist
const ensureDirExists = (dirPath) => {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
        console.log(`Created directory: ${dirPath}`);
    }
};

// Make sure the fonts directory exists
ensureDirExists(path.join(__dirname, 'assets', 'fonts'));

// Start downloading fonts
downloadFonts();
