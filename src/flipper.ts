import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

//type PageDirection = "next" | "previous";

export class AnimatedPdfViewer
{
    private pdf: PDFDocumentProxy | null = null;
//    private isAnimating = false;

    private readonly leftCanvas: HTMLCanvasElement;
    private readonly rightCanvas: HTMLCanvasElement;
    private readonly leftContext: CanvasRenderingContext2D;
    private readonly rightContext: CanvasRenderingContext2D;

    readonly wrapper: HTMLElement;
    private readonly viewport: HTMLElement;

    private pdfPageWidth = 0;

    private spreadStartPage = 1;

        public constructor(leftCanvasId: string, rightCanvasId: string, wrapperId: string, viewportId: string)
    {
        const leftCanvas = document.getElementById(leftCanvasId);
        const rightCanvas = document.getElementById(rightCanvasId);

        const wrapper = document.getElementById(wrapperId);

        if (!(leftCanvas instanceof HTMLCanvasElement))
        {
            throw new Error(`Element '${leftCanvasId}' is not a canvas.`);
        }

        if (!(rightCanvas instanceof HTMLCanvasElement))
        {
            throw new Error(`Element '${rightCanvasId}' is not a canvas.`);
        }

        if (!(wrapper instanceof HTMLElement))
        {
            throw new Error(`Element '${wrapperId}' was not found.`);
        }

        const leftContext = leftCanvas.getContext("2d");
        const rightContext = rightCanvas.getContext("2d");

        if (!leftContext || !rightContext)
        {
            throw new Error("Could not get 2D canvas context.");
        }

        const viewportElement = document.getElementById(viewportId);

        if (!(viewportElement instanceof HTMLElement))
        {
            throw new Error(`Element '${viewportId}' was not found.`);
        }

        this.leftCanvas = leftCanvas;
        this.rightCanvas = rightCanvas;
        this.leftContext = leftContext;
        this.rightContext = rightContext;

        this.wrapper = wrapper;
        this.viewport = viewportElement;
        this.spreadStartPage = 1;

        window.addEventListener("resize", () =>
        {
            if (this.pdf)
            {
                void this.renderCurrentSpread();
            }
        });
    }

    // should we use two pages based on the current viewport width and the width
    // of the PDF page at the current display scale?
    private getUseTwoPages(): boolean
    {
        if (!this.pdf) return false;

        const containerWidth = this.viewport.clientWidth;

        const displayWidth = this.pdfPageWidth * this.displayScale;

        const gap = 24;
        const padding = 32;

        return containerWidth >= (displayWidth * 2) + gap + padding;
    }

    // get the width and eight of the given page
    private async getPdfPageWidth(page: PDFPageProxy): Promise<{ width: number; height: number }>
    {
        const viewport = page.getViewport({ scale: this.renderScale });

        return { width: viewport.width, height: viewport.height };
    }

    // render the current spread (one or two pages) to the canvases
    private async renderCurrentSpread(): Promise<void>
    {
        if (!this.pdf) return;

        const useTwoPages = this.getUseTwoPages();

        await this.renderPageToCanvas(
            this.spreadStartPage,
            this.leftCanvas,
            this.leftContext
        );

        if (useTwoPages && this.spreadStartPage + 1 <= this.pdf.numPages)
        {
            this.rightCanvas.style.display = "block";

            await this.renderPageToCanvas(
                this.spreadStartPage + 1,
                this.rightCanvas,
                this.rightContext
            );
        } else
        {
            this.rightCanvas.style.display = "none";
        }
    }

    // the renderScale is the scale at which we render the PDF page to the canvas
    // the displayScale is the scale at which we display the canvas on the screen.

    // We can use a higher renderScale to improve the quality of the rendered PDF
    // while using a lower displayScale to fit more pages on the screen.
    private renderScale = 3.0;
    private displayScale = 1.5;

    // render the given pageNumber to the given canvas using the given context
    private async renderPageToCanvas(
        pageNumber: number,
        canvas: HTMLCanvasElement,
        context: CanvasRenderingContext2D
    ): Promise<void>
    {
        if (!this.pdf) return;

        const page = await this.pdf.getPage(pageNumber);

        const { width, height } = await this.getPdfPageWidth(page);
        const viewport = page.getViewport({ scale: this.renderScale });

        canvas.width = width;
        canvas.height = height;

        canvas.style.width = `${(width / this.renderScale) * this.displayScale}px`;
        canvas.style.height = `${(height / this.renderScale) * this.displayScale}px`;

        await page.render({
            canvasContext: context,
            viewport,
            canvas: null
        }).promise;
    }

    // open the given PDF file and render the first spread
    public async openFile(file: File): Promise<void>
    {
        const data = await file.arrayBuffer();

        this.pdf = await pdfjsLib.getDocument({
            data,
        }).promise;

        const firstPage = await this.pdf.getPage(1);

        this.pdfPageWidth =
            firstPage.getViewport({ scale: 1 }).width;

        this.spreadStartPage = 1;

        await this.renderCurrentSpread();
    }

    public async openUrl(url: string): Promise<void>
    {
        this.pdf = await pdfjsLib.getDocument(url).promise;

        const firstPage = await this.pdf.getPage(1);

        this.pdfPageWidth =
            firstPage.getViewport({ scale: 1 }).width;

        this.spreadStartPage = 1;

        await this.renderCurrentSpread();
    }

    // move to the next page(s)
    public async nextPage(): Promise<void>
    {
        if (!this.pdf) return;

        const increment = this.getUseTwoPages() && this.spreadStartPage > 1 ? 2 : 1;
        const nextPage = this.spreadStartPage + increment;

        if (nextPage <= this.pdf.numPages)
        {
            this.spreadStartPage = nextPage;
            await this.renderCurrentSpread();
        }
    }

    // move to the previous page(s)
    public async previousPage(): Promise<void>
    {
        if (!this.pdf) return;

        const decrement = this.getUseTwoPages() ? 2 : 1;
        const previousPage = Math.max(1, this.spreadStartPage - decrement);

        this.spreadStartPage = previousPage;
        await this.renderCurrentSpread();
    }

//    async goToPage(
//        pageNumber: number,
//        direction: PageDirection
//    ): Promise<void>
//    {
//        if (!this.pdf || this.isAnimating)
//        {
//            return;
//        }
//
//        if (pageNumber < 1 || pageNumber > this.pdf.numPages)
//        {
//            return;
//        }
//
//        this.isAnimating = true;
//
//        this.wrapper.classList.add(
//            direction === "next" ? "slide-out-left" : "slide-out-right"
//        );
//
//        await this.waitForAnimation();
//
//        this.currentPageNumber = pageNumber;
//        await this.renderPage(pageNumber);
//
//        this.wrapper.classList.remove("slide-out-left", "slide-out-right");
//
//        this.wrapper.classList.add(
//            direction === "next" ? "slide-in-right" : "slide-in-left"
//        );
//
//        await this.waitForAnimation();
//
//        this.wrapper.classList.remove("slide-in-right", "slide-in-left");
//
//        this.isAnimating = false;
//    }
//
//    async renderPage(pageNumber: number): Promise<void>
//    {
//        if (!this.pdf)
//        {
//            return;
//        }
//
//        const page = await this.pdf.getPage(pageNumber);
//
//        const renderScale = 3.0;
//        const displayScale = 1.5;
//
//        const viewport = page.getViewport({ scale: renderScale });
//
//        this.canvas.width = viewport.width;
//        this.canvas.height = viewport.height;
//
//        this.canvas.style.width =
//            `${viewport.width / renderScale * displayScale}px`;
//
//        this.canvas.style.height =
//            `${viewport.height / renderScale * displayScale}px`;
//
//        await page.render({
//            canvasContext: this.context,
//            viewport,
//        }).promise;
//    }

//    private waitForAnimation(): Promise<void>
//    {
//        return new Promise((resolve) =>
//        {
//            const computed = window.getComputedStyle(this.wrapper);
//            const duration = computed.animationDuration;
//
//            // No active animation, so don't wait forever.
//            if (!duration || duration === "0s" || duration === "0ms")
//            {
//                resolve();
//                return;
//            }
//
//            let done = false;
//
//            const finish = () =>
//            {
//                if (done) return;
//
//                done = true;
//                this.wrapper.removeEventListener("animationend", onAnimationEnd);
//                window.clearTimeout(timeoutId);
//                resolve();
//            };
//
//            const onAnimationEnd = (event: AnimationEvent) =>
//            {
//                if (event.target === this.wrapper)
//                {
//                    finish();
//                }
//            };
//
//            const timeoutId = window.setTimeout(finish, 1000);
//
//            this.wrapper.addEventListener("animationend", onAnimationEnd);
//        });
//    }
}