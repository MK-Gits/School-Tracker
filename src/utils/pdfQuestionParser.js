import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseAnswerKeyFromText, parseQuestionDocument } from './questionTextParser';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const getDocumentPages = async (file) => {
    const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        let line = '';
        for (const item of content.items) {
            if (!('str' in item)) continue;
            line += `${item.str}${item.hasEOL ? '\n' : ' '}`;
        }
        pages.push({ pageNumber, text: line, page });
    }
    return pages;
};

export const extractTextFromPdf = async (file) => {
    const pages = await getDocumentPages(file);
    return pages.map(page => page.text).join('\n');
};

const renderPageImage = async (page, pageNumber) => {
    if (typeof document === 'undefined') return null;
    const viewport = page.getViewport({ scale: 1 });
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return null;
    await page.render({ canvasContext: context, viewport }).promise;
    return {
        pageNumber,
        dataUrl: canvas.toDataURL('image/jpeg', 0.68),
    };
};

const findQuestionPage = (questionNumber, pages) => {
    const questionPattern = new RegExp(`^\\s*(?:q(?:uestion)?\\s*)?${questionNumber}(?:[.):]|\\s+[–—-]\\s+)\\s*`, 'im');
    const likelyPracticePages = pages.filter(({ text }) =>
        !/answer\s*(?:key|sheet)|step-by-step explanations|solutions/i.test(text)
    );
    const match = likelyPracticePages.find(({ text }) =>
        questionPattern.test(text)
    );
    return match?.pageNumber ?? likelyPracticePages[0]?.pageNumber ?? null;
};

const hasVisualReference = (prompt) =>
    /\b(?:grid|shaded|shading|table|diagram|chart|graph|figure|picture|image|colored|coloured|boxes|squares|map|number line)\b/i.test(prompt);

export const extractQuestionsFromPdf = async (file) => {
    const pages = await getDocumentPages(file);
    const parsed = parseQuestionDocument(pages.map(page => page.text).join('\n'));
    const usedPageNumbers = new Set();
    const questions = parsed.questions.map(question => {
        const pageNumber = findQuestionPage(question.questionNumber, pages);
        if (pageNumber) usedPageNumbers.add(pageNumber);
        return {
            ...question,
            pdfPageNumber: pageNumber,
            pdfVisualNeeded: hasVisualReference(question.prompt),
        };
    });
    const sourcePages = [];
    for (const page of pages) {
        if (!usedPageNumbers.has(page.pageNumber)) continue;
        const image = await renderPageImage(page.page, page.pageNumber);
        if (image) sourcePages.push(image);
    }
    return {
        ...parsed,
        questions,
        sourcePages,
    };
};

export const extractAnswerKeyFromPdf = async file =>
    parseAnswerKeyFromText(await extractTextFromPdf(file));
