import * as pdfjsLib from "pdfjs-dist";
import type {
    PDFDocumentProxy,
    PDFPageProxy,
    RenderTask,
} from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

type PageDirection = "next" | "previous";

export class AnimatedPdfViewer
{
    private pdf: PDFDocumentProxy | null = null;
    private currentPageNumber = 1;
    private isAnimating = false;

    private readonly canvas: HTMLCanvasElement;
    private readonly context: CanvasRenderingContext2D;
    private readonly wrapper: HTMLElement;

    public constructor(canvasId: string, wrapperId: string)
    {
        const canvas = document.getElementById(canvasId);
        const wrapper = document.getElementById(wrapperId);

        if (!(canvas instanceof HTMLCanvasElement))
        {
            throw new Error(`Element '${canvasId}' is not a canvas.`);
        }

        if (!(wrapper instanceof HTMLElement))
        {
            throw new Error(`Element '${wrapperId}' was not found.`);
        }

        const context = canvas.getContext("2d");

        if (!context)
        {
            throw new Error("Could not get 2D canvas context.");
        }

        this.canvas = canvas;
        this.context = context;
        this.wrapper = wrapper;
    }

    public async openFile(file: File): Promise<void>
    {
        const data = await file.arrayBuffer();

        this.pdf = await pdfjsLib.getDocument({ data }).promise;
        this.currentPageNumber = 1;

        await this.renderPage(this.currentPageNumber);
    }

    public async nextPage(): Promise<void>
    {
        await this.goToPage(this.currentPageNumber + 1, "next");
    }

    public async previousPage(): Promise<void>
    {
        await this.goToPage(this.currentPageNumber - 1, "previous");
    }

    private async goToPage(
        pageNumber: number,
        direction: PageDirection
    ): Promise<void>
    {
        if (!this.pdf || this.isAnimating)
        {
            return;
        }

        if (pageNumber < 1 || pageNumber > this.pdf.numPages)
        {
            return;
        }

        this.isAnimating = true;

        this.wrapper.classList.add(
            direction === "next" ? "slide-out-left" : "slide-out-right"
        );

        await this.waitForAnimation();

        this.currentPageNumber = pageNumber;
        await this.renderPage(pageNumber);

        this.wrapper.classList.remove("slide-out-left", "slide-out-right");

        this.wrapper.classList.add(
            direction === "next" ? "slide-in-right" : "slide-in-left"
        );

        await this.waitForAnimation();

        this.wrapper.classList.remove("slide-in-right", "slide-in-left");

        this.isAnimating = false;
    }

    private async renderPage(pageNumber: number): Promise<void>
    {
        if (!this.pdf)
        {
            return;
        }

        const page = await this.pdf.getPage(pageNumber);

        const renderScale = 3.0;
        const displayScale = 1.5;

        const viewport = page.getViewport({ scale: renderScale });

        this.canvas.width = viewport.width;
        this.canvas.height = viewport.height;

        this.canvas.style.width =
            `${viewport.width / renderScale * displayScale}px`;

        this.canvas.style.height =
            `${viewport.height / renderScale * displayScale}px`;

        await page.render({
            canvasContext: this.context,
            viewport,
        }).promise;
    }

    private waitForAnimation(): Promise<void>
    {
        return new Promise((resolve) =>
        {
            const computed = window.getComputedStyle(this.wrapper);
            const duration = computed.animationDuration;

            // No active animation, so don't wait forever.
            if (!duration || duration === "0s" || duration === "0ms")
            {
                resolve();
                return;
            }

            let done = false;

            const finish = () =>
            {
                if (done) return;

                done = true;
                this.wrapper.removeEventListener("animationend", onAnimationEnd);
                window.clearTimeout(timeoutId);
                resolve();
            };

            const onAnimationEnd = (event: AnimationEvent) =>
            {
                if (event.target === this.wrapper)
                {
                    finish();
                }
            };

            const timeoutId = window.setTimeout(finish, 1000);

            this.wrapper.addEventListener("animationend", onAnimationEnd);
        });
    }
}