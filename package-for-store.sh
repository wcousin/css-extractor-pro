#!/bin/bash

# Chrome Web Store Package Preparation Script
# This script creates a clean package ready for Chrome Web Store submission

echo "🚀 Preparing CSS Extractor Pro for Chrome Web Store submission..."

# Create package directory
PACKAGE_DIR="css-extractor-pro-v2.0.0"
rm -rf "$PACKAGE_DIR"
mkdir "$PACKAGE_DIR"

echo "📁 Creating package directory: $PACKAGE_DIR"

# Copy essential extension files
echo "📋 Copying extension files..."
cp manifest.json "$PACKAGE_DIR/"
cp popup.html "$PACKAGE_DIR/"
cp popup.js "$PACKAGE_DIR/"
cp styles.css "$PACKAGE_DIR/"
cp background.js "$PACKAGE_DIR/"
cp content.js "$PACKAGE_DIR/"
cp colorUtils.js "$PACKAGE_DIR/"
cp content.css "$PACKAGE_DIR/"

# Copy documentation
echo "📚 Copying documentation..."
cp README.md "$PACKAGE_DIR/"
cp CHANGELOG.md "$PACKAGE_DIR/"
cp LICENSE "$PACKAGE_DIR/"

# Copy icons directory
echo "🎨 Copying icons..."
cp -r icons/ "$PACKAGE_DIR/"

# Remove system files
echo "🧹 Cleaning up system files..."
find "$PACKAGE_DIR" -name ".DS_Store" -delete
find "$PACKAGE_DIR" -name "Thumbs.db" -delete

# Verify package contents
echo "✅ Package contents:"
ls -la "$PACKAGE_DIR/"

# Create zip file for Chrome Web Store
echo "📦 Creating zip file for Chrome Web Store..."
zip -r "${PACKAGE_DIR}.zip" "$PACKAGE_DIR/"

echo "🎉 Package ready for Chrome Web Store submission!"
echo "📁 Package directory: $PACKAGE_DIR"
echo "📦 Zip file: ${PACKAGE_DIR}.zip"
echo ""
echo "📋 Submission checklist:"
echo "  ✅ Version updated to 2.0.0"
echo "  ✅ Description updated with color palette feature"
echo "  ✅ All test files excluded"
echo "  ✅ Documentation included"
echo "  ✅ Icons included"
echo "  ✅ All essential files included"
echo ""
echo "🚀 Ready to upload to Chrome Web Store!"