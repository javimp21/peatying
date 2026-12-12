package com.ragpeat.chat;

import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/**
 * Para probar el chat desde la terminal:
 *   java -jar target\rag-peat-0.0.1-SNAPSHOT.jar ask "¿Es bueno comer manzanas?"
 */
@Component
public class AskCommand implements CommandLineRunner {

    private final ChatService chatService;

    public AskCommand(ChatService chatService) {
        this.chatService = chatService;
    }

    @Override
    public void run(String... args) {
        if (args.length < 2 || !args[0].equals("ask")) {
            return;
        }
        ChatAnswer answer = chatService.answer(args[1]);

        System.out.println("\n=== Pregunta: " + args[1] + "\n");
        System.out.println(answer.text());
        System.out.println("\n--- Fuentes citadas");
        answer.citedSources().forEach((number, source) ->
                System.out.printf("[%d] %s  %s%n", number, source.title(), source.url()));
        var usage = answer.usage();
        System.out.printf("%n--- %d búsquedas · entrada %d · caché leída %d · escrita %d · salida %d · Claude ~$%.4f%n",
                answer.searches(), usage.input(), usage.cacheRead(), usage.cacheWrite(), usage.output(), usage.estimatedUsd());
    }
}
