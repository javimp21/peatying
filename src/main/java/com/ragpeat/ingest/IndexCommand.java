package com.ragpeat.ingest;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/**
 * Lee los artículos de data/articles, los trocea y los guarda en Postgres.
 * Solo actúa con el argumento "index":
 *   .\mvnw.cmd spring-boot:run "-Dspring-boot.run.arguments=index"
 *
 * Con "index-interviews" hace lo mismo con nuestras transcripciones de entrevistas (data/transcripts).
 * Es un comando aparte a propósito: así se pueden reindexar las entrevistas sin tocar los artículos.
 */
@Component
public class IndexCommand implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(IndexCommand.class);

    private final ArticleFileStore store;
    private final InterviewFileStore interviewStore;
    private final BookFileStore bookStore;
    private final IndexService indexService;

    public IndexCommand(ArticleFileStore store, InterviewFileStore interviewStore, BookFileStore bookStore,
                        IndexService indexService) {
        this.store = store;
        this.interviewStore = interviewStore;
        this.bookStore = bookStore;
        this.indexService = indexService;
    }

    @Override
    public void run(String... args) throws Exception {
        if (args.length == 0) {
            return;
        }
        if ("index-interviews".equals(args[0])) {
            indexInterviews();
            return;
        }
        if ("index-books".equals(args[0])) {
            indexBooks();
            return;
        }
        if (!"index".equals(args[0])) {
            return;
        }

        List<Article> articles = store.loadAll();
        int changedArticles = 0, writtenChunks = 0;
        for (Article article : articles) {
            int written = indexService.index(article);
            if (written > 0) {
                changedArticles++;
                writtenChunks += written;
            }
        }
        log.info("Revisados {} artículos: {} cambiados ({} chunks nuevos), el resto sin cambios",
                articles.size(), changedArticles, writtenChunks);
    }

    private void indexInterviews() throws Exception {
        List<Interview> interviews = interviewStore.loadAll();
        int changed = 0, writtenChunks = 0;
        for (Interview interview : interviews) {
            int written = indexService.index(interview);
            if (written > 0) {
                changed++;
                writtenChunks += written;
            }
        }
        log.info("Revisadas {} entrevistas: {} cambiadas ({} chunks nuevos), el resto sin cambios",
                interviews.size(), changed, writtenChunks);
    }

    /** "index-books": las páginas de los libros (data/books) y de las newsletters (data/newsletters/issues). */
    private void indexBooks() throws Exception {
        List<BookFileStore.Page> pages = bookStore.loadAll();
        int changed = 0, writtenChunks = 0;
        for (BookFileStore.Page page : pages) {
            int written = indexService.index(page);
            if (written > 0) {
                changed++;
                writtenChunks += written;
            }
        }
        log.info("Revisadas {} páginas de libros y newsletters: {} cambiadas ({} chunks nuevos), el resto sin cambios",
                pages.size(), changed, writtenChunks);
    }
}
