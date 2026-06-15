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
const viewer = new AnimatedPdfViewer("leftPdfCanvas", "rightPdfCanvas", "pdfWrapper", "viewport");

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

