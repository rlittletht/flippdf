import './style.css'
import { AnimatedPdfViewer } from './flipper';

// document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
//   <div>
//     <h1>Flip PDF</h1>
//     <p class="read-the-docs">
//       Edit src/main.ts and save to test hot module replacement
//     </p>
//   </div>
// `

// vcreate the name animated pdf viewer and attach it to the left and right canvases as well as the wrapper and the viewport

const viewer = new AnimatedPdfViewer("leftPdfCanvas", "rightPdfCanvas", "curlPdfCanvasLeft", "curlPdfCanvasRight", "pdfWrapper", "viewport");

// Check for PDF parameter in URL
const urlParams = new URLSearchParams(window.location.search);
const pdfParam = urlParams.get('pdf');

if (pdfParam)
{
  // Load PDF from relative path
  void viewer.openUrl(pdfParam);
}

// get the chooser and navigation buttons and attach listeners to them

const fileInput = document.getElementById("fileInput") as HTMLInputElement;
const nextButton = document.getElementById("nextButton") as HTMLButtonElement;
const prevButton = document.getElementById("prevButton") as HTMLButtonElement;

fileInput.addEventListener("change", async () =>
{
  const file = fileInput.files?.[0];

  if (file)
  {
    await viewer.openFile(file);
  }
});

nextButton.addEventListener("click", () =>
{
  void viewer.nextPage();
});

prevButton.addEventListener("click", () =>
{
  void viewer.previousPage();
});

