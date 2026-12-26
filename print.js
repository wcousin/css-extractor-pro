// Prints the Snapshot picture handed over by the side panel, then closes.
const image = document.getElementById('snapshot');
const source = location.hash.slice(1);
if (source.startsWith(`blob:${location.origin}/`)) {
    image.addEventListener('load', () => window.print());
    window.addEventListener('afterprint', () => window.close());
    image.src = source;
}
